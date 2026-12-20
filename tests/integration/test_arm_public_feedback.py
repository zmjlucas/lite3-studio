"""R5 serial feedback through the gateway and public SDK."""
import asyncio
import io
import json
import math
import unittest
from unittest.mock import patch

from lite3.sdk import Robot
from lite3.server.arm.gateway import ArmGateway
from lite3.server.arm.motion import ArmMotionGateway
from lite3.server.arm.worker import SerialSession
from lite3.server.control.service import ControlService
from tests.fixtures.http_connection import ControlEndpoint


class SerialPort:
    def __init__(self, frame):
        self.frame = frame

    def reset_input_buffer(self):
        self.input = io.BytesIO(json.dumps(self.frame).encode() + b'\n')

    def write(self, data):
        return len(data)

    def read(self, count):
        return self.input.read(count)

    def close(self):
        pass


class ArmPublicFeedbackTests(unittest.IsolatedAsyncioTestCase):
    async def test_polling_across_lease_fault_and_reconnect(self):
        transport = ArmGateway('/dev/testR5')
        gateway = ArmMotionGateway('/dev/testR5', transport=transport)
        control = ControlService(dog_enabled=False, arm_gateway=gateway)
        endpoint = ControlEndpoint(control, gateway)
        positions = dict.fromkeys('bsewh', 0.)
        sample = dict(position_deg=positions, moving=False, observed=True, motion_enabled=False, reason=None)

        async def wait_until(predicate):
            async with asyncio.timeout(3):
                while not predicate():
                    await asyncio.sleep(.02)

        with patch.object(transport, '_start'), patch.object(transport, '_exchange', return_value=sample) as read, \
                patch('lite3.sdk._client.build_opener', return_value=endpoint):
            control.start()
            try:
                async with Robot('http://127.0.0.1:8080', startup_hook=None) as client:
                    await wait_until(lambda: gateway.status()['cached_feedback'])
                    self.assertTrue((await client.status()).arm.cached_feedback.fresh)
                    async with client.control():
                        positions['b'] = 30.
                        await wait_until(lambda: read.call_count >= 2)
                        self.assertEqual((await client.status()).arm.cached_feedback.position_deg.base, 30.)
                        read.side_effect = OSError('serial failure')
                        await wait_until(lambda: gateway.status()['reconnect_required'])
                        count = read.call_count
                        await asyncio.sleep(.55)
                        self.assertEqual(read.call_count, count)
                        read.side_effect = None
                        await client.arm.reconnect()
                        await wait_until(lambda: read.call_count > count)
                        self.assertTrue((await client.status()).arm.cached_feedback.fresh)
            finally:
                control.close()
        self.assertFalse(gateway._poller.is_alive())

    async def test_raw_shoulder_sign_reaches_live_and_cached_sdk_feedback(self):
        port = SerialPort({'T': 1051, 'b': math.pi / 6, 'e': 0, 'w': 0, 't': 0})
        session = SerialSession('/dev/testR5')
        session._port = port
        self.addCleanup(session.close)
        transport = ArmGateway('/dev/testR5')
        gateway = ArmMotionGateway('/dev/testR5', transport=transport)
        control = ControlService(environment='dev', dog_enabled=False, arm_gateway=gateway)
        self.addCleanup(control.close)
        endpoint = ControlEndpoint(control, gateway)

        def exchange(deadline):
            reply = {'id': transport._request_id, 'ok': True, 'state': session.read_state()}
            return transport._validate_reply(reply)

        with patch.object(transport, '_start'), patch.object(transport, '_exchange', side_effect=exchange), \
                patch('lite3.sdk._client.build_opener', return_value=endpoint):
            async with Robot('http://127.0.0.1:8080') as client:
                for raw_shoulder, expected, move in ((-math.pi / 4, 45, 1), (math.pi / 6, -30, 0)):
                    with self.subTest(raw_shoulder=raw_shoulder):
                        port.frame.update(s=raw_shoulder, move=move)
                        state = await client.arm.sample()
                        cached = (await client.status()).arm.cached_feedback
                        self.assertTrue(state.observed)
                        self.assertIsNotNone(cached)
                        self.assertIs(state.moving, bool(move))
                        self.assertIs(cached.moving, bool(move))
                        self.assertAlmostEqual(state.position_deg.shoulder, expected)
                        self.assertAlmostEqual(cached.position_deg.shoulder, expected)
                        self.assertAlmostEqual(state.position_deg.base, 30)
                        self.assertAlmostEqual(cached.position_deg.base, 30)

    def test_invalid_or_missing_move_faults_the_serial_session(self):
        for value in (None, 2, True):
            with self.subTest(move=value):
                frame = {'T': 1051, 'b': 0, 's': 0, 'e': 0, 'w': 0, 't': 0}
                if value is not None:
                    frame['move'] = value
                session = SerialSession('/dev/testR5')
                session._port = SerialPort(frame)
                with self.assertRaises(ValueError):
                    session.read_state()
                self.assertFalse(session.connected)
                with self.assertRaisesRegex(RuntimeError, 'reconnect'):
                    session.read_state()
