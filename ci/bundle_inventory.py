"""Record modules in Metro's source maps, without printing sources or embedding maps."""
import hashlib
import json
from pathlib import Path
import sys

from check_package import EFFECTS, local_file, require

watched = {'glob', 'minimatch', 'postcss', 'tar', 'image-size', 'zod',
           'multitars', 'test-exclude', 'chromium-edge-launcher'}
# Only the five checked-in original scenes, byte-for-byte, can enter Metro.
art = Path(__file__).resolve().parents[1] / "art"
scenes = [art / (name + ".png") for name in
          ("main", "mistakes", "skill", "kiteLandscape", "kiteSail")]
for scene in scenes:
    local_file(scene)
images = sorted(hashlib.sha256(scene.read_bytes()).hexdigest() for scene in scenes)
root = Path(sys.argv[1]).resolve()
metadata = json.loads((root / 'metadata.json').read_text())['fileMetadata']
for platform in ('android', 'ios'):
    bundle = (root / metadata[platform]['bundle']).resolve()
    require(bundle.is_relative_to(root) and bundle.suffix == '.hbc', 'Missing Hermes bundle')
    local_file(bundle)
    assets = metadata[platform]["assets"]
    digests, pictures = [], []
    for entry in assets:
        path = (root / entry["path"]).resolve()
        require(path.is_relative_to(root), "Unexpected asset path")
        if entry["ext"] == "png":
            require(path.stat().st_size <= 200000, "Oversized scene")
            pictures.append(hashlib.sha256(path.read_bytes()).hexdigest())
            continue
        require(entry["ext"] == "wav"
                and path.stat().st_size <= 24000, "Unexpected mobile asset")
        digests.append(hashlib.sha256(path.read_bytes()).hexdigest())
    require(sorted(pictures) == images, "Missing or unexpected scene")
    print(platform, "verified original scenes", len(pictures))
    require(sorted(digests) == sorted(EFFECTS.values()), "Missing or unexpected effects")
    print(platform, "verified local effects", len(digests))
    mapping = bundle.with_suffix('.hbc.map')
    sources = json.loads(mapping.read_bytes())['sources']
    require(any(s.endswith('/App.tsx') for s in sources) and
            any('node_modules/react-native/' in s for s in sources),
            'Missing application or React Native sources')
    modules = [s for s in sources if 'node_modules/' in s]
    matches = set()
    for source in modules:
        parts = source.split('node_modules/')[1:]
        matches.update(part.split('/')[0] for part in parts if part.split('/')[0] in watched)
        if source.endswith('/metro/src/lib/imageSize.js'):
            matches.add('Metro imageSize')
    print(platform, 'sources', len(sources), 'dependency sources', len(modules),
          'watched paths', sorted(matches), 'map SHA-256', hashlib.sha256(mapping.read_bytes()).hexdigest())
    require(not matches, 'Reassess dependency exposure in mobile bundle')
