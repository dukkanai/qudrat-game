"""Generate disposable native projects from the locked Expo template only."""
import os
from pathlib import Path, PurePosixPath
import plistlib
import re
import subprocess
import sys
import tarfile
import tempfile
from xml.etree import ElementTree

from check_package import APP, check_name, require

platform = sys.argv[1]
require(platform in ('ios', 'android') and not Path(platform).exists(),
        'Use a clean disposable checkout')
with tempfile.TemporaryDirectory() as work:
    template = Path(work).resolve() / 'clean.tgz'
    with tarfile.open('node_modules/expo/template.tgz') as src, tarfile.open(template, 'w:gz') as dst:
        for member in src:
            # Exclude the stock debug key by name before opening any member.
            if member.name == 'package/android/app/debug.keystore':
                continue
            check_name(member.name, packaged=False)
            require(member.isfile() and PurePosixPath(member.name).parts[0] == 'package',
                    'Unexpected template member')
            dst.addfile(member, src.extractfile(member))
    subprocess.run(['node_modules/.bin/expo', 'prebuild', '--no-install', '--platform',
                    platform, '--template', str(template)], check=True,
                   env={**os.environ, 'EXPO_OFFLINE':'1','EXPO_NO_DOTENV':'1',
                        'EXPO_NO_TELEMETRY':'1','CI':'1'})

if platform == 'android':
    gradle = Path('android/app/build.gradle')
    body, configs = re.subn(r'(?ms)^    signingConfigs \{.*?^    \}\n', '', gradle.read_text())
    body, refs = re.subn(r'(?m)^\s*signingConfig signingConfigs.debug\s*$', '            signingConfig null', body)
    require(configs == 1 and refs == 2 and 'signingConfigs' not in body
            and 'release {\n' in body and not list(Path('android').rglob('*.keystore')),
            'Unexpected signing configuration')
    gradle.write_text(body)
    props = Path('android/gradle/wrapper/gradle-wrapper.properties')
    require(r'distributionUrl=https\://services.gradle.org/distributions/gradle-8.14.3-bin.zip'
            in props.read_text().splitlines(), 'Unexpected Gradle distribution')
    with props.open('a') as f:
        f.write('\ndistributionSha256Sum=bd71102213493060956ec229d946beee57158dbd89d0e62b91bca0fa2c5f3531\n')
    root = ElementTree.parse('android/app/src/main/AndroidManifest.xml')
    removed = {x.get('{http://schemas.android.com/apk/res/android}name')
               for x in root.findall('uses-permission')
               if x.get('{http://schemas.android.com/tools}node') == 'remove'}
    require({'android.permission.INTERNET', 'android.permission.VIBRATE'} <= removed,
            'Permission removal missing')
else:
    project, = Path('ios').glob('*.xcodeproj')
    info = plistlib.loads((project.parent / project.stem / 'Info.plist').read_bytes())
    require(not any('UsageDescription' in key for key in info)
            and APP in (project / 'project.pbxproj').read_text()
            and (project / 'xcshareddata/xcschemes' / (project.stem+'.xcscheme')).is_file(),
            'Unexpected simulator project')
print('Prebuild OK:', platform)
