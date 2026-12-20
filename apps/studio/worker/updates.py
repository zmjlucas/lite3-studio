"""Check the stable Studio release without blocking the session loop."""

import os
import platform
import re
import sys
import json
from urllib.request import Request, urlopen

LATEST = 'https://api.github.com/repos/zmjlucas/lite3-studio/releases/latest'


def parse_semver(version):
    match = re.fullmatch(
        r'v?(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)(?:[+][0-9A-Za-z.-]+)?', version
    )
    if not match:
        raise ValueError('Expected a stable Studio version')
    return tuple(map(int, match.groups()))


def select_asset(assets, version, system, machine):
    arch = machine.lower()
    targets = []
    if system == 'darwin' and arch in ('arm64', 'aarch64'):
        targets = ['macos-arm64.dmg']
    elif arch in ('x86_64', 'amd64'):
        if system == 'linux':
            targets = ['linux-x64.AppImage', 'linux-x64.deb']
            if not os.getenv('APPIMAGE') and sys.executable.startswith('/usr/bin/lite3-worker'):
                targets.reverse()
        elif system == 'win32':
            targets = ['windows-x64.exe']
        elif system == 'darwin':
            targets = ['macos-x64.dmg']
    for target in targets:
        name = f'Lite3-Studio_{version}_{target}'
        for asset in assets:
            if asset['name'] == name:
                return asset
    return None


def check_updates(current_version):
    request = Request(LATEST, headers={'User-Agent': f'Lite3-Studio/{current_version}'})
    with urlopen(request, timeout=5) as response:
        release = json.load(response)
    tag = release['tag_name']
    latest = tag.removeprefix('v')
    available = not (release.get('draft') or release.get('prerelease')) and (
        parse_semver(tag) > parse_semver(current_version)
    )
    url = release['html_url']
    asset = select_asset(release.get('assets', []), latest, sys.platform, platform.machine())
    return dict(
        currentVersion=current_version,
        latestVersion=latest,
        updateAvailable=available,
        releaseUrl=url,
        downloadUrl=asset['browser_download_url'] if asset else url,
        assetName=asset['name'] if asset else None,
        publishedAt=release.get('published_at'),
        notes=(release.get('body') or '')[:1200],
    )
