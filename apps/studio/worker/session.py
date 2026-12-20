"""The worker owns a single viewer connection and at most one control session."""

from dataclasses import asdict
import asyncio
from lite3.sdk import (
    Profile,
    list_profiles,
    save_profile,
    Robot,
    Deg,
    ExecutionSettings,
    __version__,
    ssh_setup,
    SshSetup,
)

from .commands import Commands
from .files import Files
from .frames import Frames
from .maintenance import maintain


class Session(Commands, Files):
    def __init__(self, emit):
        super().__init__()
        self.emit = emit
        self.frames = Frames(emit)
        self.robot = self.control = self.profile = self.status = None
        self.busy = self.error = self.recorder = self.review = None
        self._session_password = self._operation = None
        self._closing = set()
        self.sources = []
        self.profiles = list_profiles()
        self.progress = None
        self.cursor = None
        self.record_info = {}
        self.review_info = {}
        self.export_settings = ExecutionSettings()
        self.init_files()
        self.guard = asyncio.Lock()
        self.closed = asyncio.Event()

    def log(self, value):
        self.emit(event='log', data=str(value))

    def state(self):
        features = self.robot.compatibility if self.robot else None
        return dict(
            profile=self.profile,
            profiles=self.profiles,
            connected=bool(self.robot or self.profile),
            controlling=bool(self.control and self.control.active),
            status=self.status,
            sources=self.sources,
            sdk=__version__,
            exportSettings=self.export_settings,
            service=features.release.server if features else None,
            recording=self.recorder.mode if self.recorder else None,
            reviewing=self.review is not None,
            busy=self.busy,
            error=self.error,
            target=self.target,
            armHistory=self.arm_history,
            pendingArm=self.pending_arm,
            cameraCompatible=bool(features and features.camera),
            controlCompatible=bool(features and features.control),
            sequence=self.sequence.to_dict(),
            path=self.path,
            modified=self.modified,
            recent=self.recent,
            evidence=self.runner.result if self.runner else None,
            cursor=self.cursor,
            recordInfo=self.record_info,
            reviewInfo=self.review_info,
        )

    def update(self):
        self.emit(event='state', data=self.state())

    async def monitor(self):
        while not self.closed.is_set():
            await asyncio.sleep(0.2)
            robot = self.robot
            if self.recorder:
                self.record_info.update(size=await self.recorder.size_bytes())
            if robot is None or self.busy in ('reconnect', 'disconnect'):
                continue
            if robot.compatibility and robot.compatibility.control:
                try:
                    status = asdict(await robot.status())
                except Exception as error:
                    if self.robot is robot:
                        self.status = None
                        self.error = str(error)
                else:
                    if self.robot is robot:
                        self.accept_status(status)
            if self.robot is robot:
                if self.control and not self.control.active and not self.busy:
                    try:
                        await self.release()
                    except Exception as error:
                        self.log(error)
                self.update()

    def require_control(self):
        if self.review or not self.status or not self.control or not self.control.active:
            raise RuntimeError('Take control of the live robot first')
        return self.control

    async def release(self):
        control, self.control = self.control, None
        self.pending_arm = False
        if control:
            try:
                return await control.stop_and_release()
            finally:
                self.runner = None

    async def disconnect(self, force=False, *, retry=False):
        if not retry:
            self.profile = self.error = self._session_password = None
        robot, self.robot = self.robot, None
        self.status = None
        self.target = {}
        self.arm_history = []
        self.sources = []
        await self.frames.set_robot(None)
        try:
            if self.recorder:
                from .recordings import recordings

                await recordings(self, 'stop')
        except Exception as error:
            self.log(f'Recording finalization failed: {error}')
            if not force:
                raise
        finally:
            if force:
                control, self.control = self.control, None
                self.pending_arm = False
                self.runner = None
                task = asyncio.create_task(self._close_interrupted(control, robot))
                self._closing.add(task)
                task.add_done_callback(self._closing.discard)
                await asyncio.wait([task], timeout=0.25)
            else:
                try:
                    await self.release()
                finally:
                    if robot:
                        await robot.aclose()

    async def _close_interrupted(self, control, robot):
        # SDK shutdown drains outstanding I/O. Let it finish outside the UI request.
        for close in (control and control.stop_and_release, robot and robot.aclose):
            if close:
                try:
                    await close()
                except Exception as error:
                    self.log(error)

    async def reconnect(self):
        if not self.profile or self.review:
            raise RuntimeError('No live profile to reconnect')
        selected = self.profile
        try:
            await asyncio.shield(self.disconnect(force=True, retry=True))
            return await self.connect(asdict(selected), self._session_password)
        except Exception as error:
            self.profile = selected
            self.error = str(error)
            raise

    async def connect(self, profile, password=None):
        if self.robot or self.review:
            raise RuntimeError('Disconnect the current target or close playback first')
        selected = Profile(**profile)
        if not (selected.url or selected.direct):
            password = password or "'"
        robot = Robot.connect(selected, owner='Lite3 Studio', password=password, startup_hook=None)
        try:
            await robot.__aenter__()
            if robot.compatibility.control:
                self.accept_status(asdict(await robot.status()))
            if robot.compatibility.camera:
                try:
                    self.sources = (await robot.camera.sources()).sources
                except Exception as error:
                    self.log(error)
            self.profile, self.robot = selected, robot
            self.error = None
            self.export_settings = ExecutionSettings(constraints=robot.constraints)
            if not self.sequence.steps and not self.path and not self.sequence.poses:
                self.sequence = robot.sequence()
            await self.frames.set_robot(robot if robot.compatibility.camera else None)
            if robot.compatibility.release.warning:
                self.log(robot.compatibility.release.warning)
        except BaseException:
            await robot.aclose()
            self.status = self.robot = self.profile = None
            self.arm_history = []
            raise
        self._session_password = password or None
        self.log('Connected to ' + selected.name)
        return self.state()

    async def handle(self, method, params):
        if method == 'check_updates':
            from .updates import check_updates

            return await asyncio.to_thread(check_updates, __version__)
        if method == 'state':
            return self.state()
        if method in ('subscribe', 'unsubscribe'):
            return getattr(self.frames, method)(**params)
        if method == 'snapshot':
            return await self.frames.snapshot(**params)
        if method == 'estop':
            if self.review or not self.robot:
                raise ValueError('Connect to a live robot')
            status = await self.robot.emergency_stop()
            self.accept_status(asdict(status))
            try:
                await self.release()
            except Exception as error:
                self.log(error)
            return status
        if method == 'release':
            return await self.release()
        if method == 'cancel_wait':
            return self.require_control().cancel_wait()
        if method == 'files' and params['op'] in ('preview', 'pause'):
            return await self.files(**params)
        if method == 'preview':
            return await self.command(params['text'], False)
        if method == 'execute' and params['method'] == 'dog.end_drive':
            return await self.execute(**params)
        if method == 'disconnect' and params.get('force'):
            if self._operation and self.busy != 'disconnect':
                self._operation.cancel()
            return await self.disconnect(force=True)
        if self.guard.locked():
            raise RuntimeError('Wait for the current operation')
        await self.guard.acquire()
        self._operation = asyncio.current_task()
        quiet = method == 'execute' and params['method'] == 'dog.velocity'
        try:
            if not quiet:
                self.busy = method
                self.update()
            return await self.dispatch(method, params)
        except asyncio.CancelledError:
            if not self.profile and method != 'connect':
                if method in ('reconnect', 'ssh_setup'):
                    return None
                raise RuntimeError('Disconnected') from None
            raise
        finally:
            self._operation = None
            self.busy = None
            self.guard.release()

    async def dispatch(self, method, params):
        if method == 'ssh_setup':
            approved = params.get('approved')
            return await ssh_setup(
                self.profile if params.get('retry') else Profile(**params['profile']),
                password=(self._session_password if params.get('retry') else params.get('password')) or "'",
                approved=SshSetup(**approved) if approved else None,
                deployment=params.get('deployment', False),
            )
        if method == 'connect':
            return await self.connect(**params)
        if method == 'disconnect':
            return await self.disconnect(force=bool(self.error and not self.status))
        if method == 'reconnect':
            return await self.reconnect()
        if method == 'save_profile':
            await asyncio.to_thread(save_profile, Profile(**params['profile']))
            self.profiles = await asyncio.to_thread(list_profiles)
            return self.profiles
        if method == 'service':
            selected = Profile(**params['profile'])
            if self.review or self.control or self.recorder or (self.profile and selected != self.profile):
                raise RuntimeError('End control and recording before maintenance on this target')
            return await maintain(
                selected,
                params['action'],
                params.get('password') or "'",
                lambda msg: self.emit(event='progress', data=msg),
            )
        if method == 'files':
            return await self.files(**params)
        if method == 'recording':
            from .recordings import recordings

            return await recordings(self, **params)
        if method == 'save_pose':
            return self.save_pose(**params)
        if self.review or not self.robot:
            raise RuntimeError('Connect to a live robot')
        if method == 'take_control':
            if self.control:
                if self.control.active:
                    raise RuntimeError('Already controlling')
                await self.release()
            control = self.robot.control(
                strict=params.get('strict', True), tolerance=Deg(params.get('tolerance', 5))
            )
            self.control = await control.__aenter__()
            try:
                self.accept_status(asdict(await self.robot.status()))
                self.export_settings = control.settings
            except BaseException:
                await self.release()
                raise
            return True
        if method in ('sample', 'reconnect_arm'):
            result = await self.robot.arm.sample() if method == 'sample' else await self.robot.arm.reconnect()
            self.accept_status(asdict(await self.robot.status()))
            return result
        if method == 'sync':
            return await self.sync()
        if method == 'command':
            return await self.command(params['text'], True)
        if method == 'execute':
            return await self.execute(**params)
        if method == 'pending_result':
            if self.runner and self.runner.result.phase == 'pending':
                return await self.runner.reconcile()
            if self.pending_arm:
                control = self.require_control()
                self.pending_arm = False
                return await self.arm_result(control.pending_result)
            return await self.require_control().pending_result()
        if method == 'reset':
            return await self.robot.reset(params['revision'])
        raise ValueError('Unknown operation ' + method)

    async def shutdown(self):
        self.closed.set()
        await self.disconnect(force=bool(self.error and not self.status))
