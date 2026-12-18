"""Read the public npm OSV snapshot locally. Never upload the lockfile or query package names."""
import json
from pathlib import Path
import subprocess
import sys
import zipfile

packages = {}
for path, item in json.loads(Path('package-lock.json').read_text())['packages'].items():
    if not path:
        continue
    name = item.get('name', path.split('node_modules/')[-1])
    versions = packages.setdefault(name, {})
    version = item['version']
    versions[version] = versions.get(version, True) and item.get('dev', False)

records = []
with zipfile.ZipFile(sys.argv[1]) as archive:
    count = 0
    for member in archive.infolist():
        if not member.filename.endswith('.json'):
            continue
        if member.file_size > 32*1024*1024:
            raise SystemExit('Oversized advisory')
        entry = json.loads(archive.read(member))
        count += 1
        if entry.get('withdrawn'):
            continue
        for affected in entry.get('affected', []):
            pkg = affected.get('package', {})
            name = pkg.get('name')
            if pkg.get('ecosystem') != 'npm' or name not in packages:
                continue
            records.append([entry['id'], name, affected.get('versions', []),
                            affected.get('ranges', []), entry.get('database_specific', {}).get('severity', 'UNKNOWN')])
if not records:
    raise SystemExit('Empty or incompatible advisory data')
print('OSV entries', count, 'locked package names', len(packages), flush=True)
sys.exit(subprocess.run(['node', 'ci/match.cjs'], input=json.dumps([packages, records]), text=True).returncode)
