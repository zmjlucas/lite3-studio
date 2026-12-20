import io
import json
from unittest.mock import patch

import pytest

from apps.studio.worker.updates import check_updates, parse_semver, select_asset


@pytest.mark.parametrize(
    'system,arch,suffix',
    [
        ('darwin', 'arm64', 'macos-arm64.dmg'),
        ('darwin', 'x86_64', 'macos-x64.dmg'),
        ('win32', 'AMD64', 'windows-x64.exe'),
        ('linux', 'x86_64', 'linux-x64.AppImage'),
    ],
)
def test_platform_installer(system, arch, suffix):
    name = 'Lite3-Studio_1.10.0_' + suffix
    assets = [{'name': 'SHA256SUMS'}, {'name': name}]
    assert select_asset(assets, '1.10.0', system, arch)['name'] == name
    assert select_asset(assets, '1.10.0', 'linux', 'arm64') is None


def test_numeric_versions_and_fallback():
    assert parse_semver('v1.0.0') < parse_semver('1.0.1')
    release = dict(tag_name='v1.10.0', html_url='release')
    with patch('apps.studio.worker.updates.urlopen', return_value=io.BytesIO(json.dumps(release).encode())):
        info = check_updates('1.2.0')
    assert info['updateAvailable']
    assert info['downloadUrl'] == 'release'
    release.update(prerelease=True, tag_name='v2.0.0-beta')
    with patch('apps.studio.worker.updates.urlopen', return_value=io.BytesIO(json.dumps(release).encode())):
        assert not check_updates('1.2.0')['updateAvailable']


def test_timeout():
    with patch('apps.studio.worker.updates.urlopen', side_effect=TimeoutError), pytest.raises(TimeoutError):
        check_updates('1.0.0')
