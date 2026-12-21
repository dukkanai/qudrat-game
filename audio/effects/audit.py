"""Offline asset QA: python3 -B audio/effects/audit.py. No playback or writes."""
import hashlib
import math
import re
import struct
import wave
from pathlib import Path

from synthesize import durations

HERE = Path(__file__).resolve().parent


def measure(path, ms):
    with wave.open(str(path), "rb") as stream:
        rate = stream.getframerate()
        count = stream.getnframes()
        if (stream.getnchannels(), stream.getsampwidth(), stream.getcomptype()) != (1, 2, "NONE"):
            raise ValueError("expected mono PCM16")
        if rate not in (8000, 11025, 16000) or count != ms * rate // 1000 or not 100 <= ms <= 1500:
            raise ValueError("unexpected rate or duration")
        data = stream.readframes(count)
    if len(data) != count * 2 or path.stat().st_size != len(data) + 44:
        raise ValueError("truncated or unexpected WAV data")
    samples = struct.unpack(f"<{count}h", data)
    peak = max(map(abs, samples))
    rms = math.sqrt(sum(x * x for x in samples) / count) / 32768
    idle = "_idle" in path.stem
    if peak > 16384 or not 0.01 <= rms <= (0.034 if idle else 0.082):
        raise ValueError(f"level outside mix limits ({peak=}, {rms=})")
    if abs(sum(samples) / count) > 0.005 * 32768:
        raise ValueError("excessive DC offset")
    # Require zero endpoints and a linear upper bound over both 12 ms fades.
    edge = 0.012 * rate
    if path.stem in ("dune_low", "dune_high", "dune_sand"):
        # Continuous loops join at a zero crossing instead of fading each cycle.
        if max(abs(samples[0]), abs(samples[-1])) > 64:
            raise ValueError("abrupt loop seam")
        edge = 0
    for i in range(math.ceil(edge)):
        if max(abs(samples[i]), abs(samples[-1-i])) > peak * i / edge + 0.5:
            raise ValueError(f"abrupt fade at offset {i}")
    return count / rate, peak / 32768, rms, hashlib.sha256(data).digest()


def main():
    waiting = dict(idle0=950, idle1=1180, idle2=1410)
    expected = {f"{room}_{event}": ms for room, cues in durations.items()
                for event, ms in {**cues, **waiting}.items()}
    files = {path.stem: path for path in HERE.glob("*.wav")}
    source = (HERE.parents[1] / "effects.ts").read_text(encoding="utf-8")
    entries = re.findall(r'(\w+):\s*\(\)\s*=>\s*require\(["\']\./audio/effects/(\w+)\.wav["\']\)', source)
    if sorted(entries) != sorted((name, name) for name in expected):
        raise SystemExit("effects.ts must map each asset exactly once under its own name")
    dune = dict(dune_low=600, dune_high=600, dune_sand=725, dune_land=450)
    motor = (HERE.parents[1] / "dune/sound.ts").read_text(encoding="utf-8")
    if sorted(re.findall(r'require\("\.\./audio/effects/(\w+)\.wav"\)', motor)) != sorted(dune):
        raise SystemExit("missing or unexpected dune sound")
    expected.update(dune)
    if len(expected) != 70 or files.keys() != expected.keys():
        raise SystemExit(f"unexpected inventory: {files.keys() ^ expected.keys()}")
    seen = {}
    levels = {}
    for name in sorted(files):
        try:
            seconds, peak, rms, digest = measure(files[name], expected[name])
        except (ValueError, EOFError, OSError, wave.Error) as error:
            raise SystemExit(f"{name}: {error}") from error
        if digest in seen:
            raise SystemExit(f"identical waveforms: {seen[digest]}, {name}")
        seen[digest] = name
        levels[name] = rms
        print(f"{name:20} {seconds:.4f}s  peak={peak:.5f}  RMS={rms:.5f}")
    for room in durations:
        a, b, c = (levels[f"{room}_{event}"] for event in waiting)
        if not a < b < c:
            raise SystemExit(f"{room}: waiting levels must rise")
    size = sum(path.stat().st_size for path in files.values())
    print(f"PASS: {len(files)} distinct local WAVs, {size} bytes")


if __name__ == "__main__":
    main()
