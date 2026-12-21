"""Small synthetic fixtures. No actual credentials, binaries or device needed."""
import io
from pathlib import Path
import json
import subprocess
import unittest

from check_package import check_stream, expected_effects, check_files, APP, check_name, manifest, scan


class Gates(unittest.TestCase):
    def test_denied_files(self):
        for name in ('../other', 'release.keystore', 'assets/.env.local',
                     'META-INF/APP.RSA', 'assets/audio/v1/scripts.json',
                     'Frameworks/_CodeSignature/CodeResources', 'src/App.test.tsx'):
            with self.subTest(name=name), self.assertRaises(SystemExit):
                check_name(name)
        check_name('assets/index.android.bundle')

    def test_effects(self):
        for platform in ("source", "android", "ios"):
            remaining = expected_effects(platform)
            self.assertEqual(len(remaining), 70)
            for name in list(remaining):
                with self.assertRaises(SystemExit):
                    check_stream(name, io.BytesIO(b"changed"), remaining)
                effect = Path(name).stem.removeprefix("audio_effects_")
                data = Path("audio/effects", effect + ".wav").read_bytes()
                check_stream(name, io.BytesIO(data), remaining)
                for invalid in (name, "../" + name, "extra.wav", "voice.m4a"):
                    with self.assertRaises(SystemExit):
                        check_stream(invalid, io.BytesIO(data), remaining)
            self.assertFalse(remaining)
            with self.assertRaises(SystemExit):
                check_files(Path("."), [], platform)

    def test_split_pattern(self):
        data = b' ' * (1024*1024-2) + b'ghp_' + b'Z'*32
        with self.assertRaises(SystemExit):
            scan(io.BytesIO(data))

    def test_permissions(self):
        xml = f"""<manifest package="{APP}" xmlns:android="http://schemas.android.com/apk/res/android">
          <application android:allowBackup="false" /></manifest>"""
        manifest(xml)
        for changed in [xml.replace('false', 'true'), xml.replace('<application',
                '<uses-permission android:name="android.permission.INTERNET"/><application')]:
            with self.assertRaises(SystemExit):
                manifest(changed)

    def test_intervals(self):
        data = [{'example': {'1.1.0': False, '2.0.0': False, '3.0.0': True}},
                [['EXAMPLE-1', 'example', [], [{'type': 'SEMVER', 'events': [
                    {'introduced': '1.1.0'}, {'fixed': '2.0.0'},
                    {'introduced': '2.9.9'}, {'last_affected': '3.0.0'}]}], 'HIGH']]]
        result = subprocess.run(['node', 'ci/match.cjs'], text=True, input=json.dumps(data),
                                capture_output=True)
        self.assertEqual(result.returncode, 1)
        self.assertIn('1.1.0 nondev', result.stdout)
        self.assertNotIn('2.0.0', result.stdout)
        self.assertIn('3.0.0 dev', result.stdout)


if __name__ == '__main__':
    unittest.main()
