"""Original procedural pickup sounds, phase 1. Run with python3 -B audio/effects/dune.py.
No recordings, instrument samples or external dependencies. Rebuilds just these four WAVs.
"""
import hashlib
from math import exp, sin, sqrt, tanh, tau
from pathlib import Path
from random import Random
import struct
import wave

RATE = 16000
HERE = Path(__file__).resolve().parent


def noise(rng, n, cutoff):
    """Circular low-pass noise. Prime the filter with a preceding loop."""
    k = exp(-tau * cutoff / RATE)
    white = [rng.uniform(-1, 1) for _ in range(n)]
    values = []
    x = 0
    for v in white * 2:
        x = x * k + v * (1 - k)
        values.append(x)
    return values[n:]


def engine(cycles):
    # A four-stroke six-cylinder, two crank revolutions per cycle. Each
    # bank takes a slightly different route through the exhaust manifold.
    rng = Random(922 + cycles)
    n = 600 * RATE // 1000
    out = [0.] * n
    breath = noise(rng, n, 1900)
    period = n / (6 * cycles)
    for beat in range(6 * cycles):
        delay = (0, .085, -.05, .06, -.07, .018)[beat % 6]
        start = round((beat + delay + rng.uniform(-.024, .024)) * period)
        power = rng.uniform(.72, 1.14) * (1 if beat % 2 else .81)
        for j in range(RATE // 10):
            i = (start + j) % n
            t = j / RATE
            # Exhaust pressure, body resonance and a short valve hiss.
            pulse = (sin(tau * (94 if cycles == 8 else 160) * t) * exp(-98*t)
                     + .54 * sin(tau * (263 + beat % 2 * 42) * t) * exp(-182*t)
                     + .23 * sin(tau * 526 * t) * exp(-370*t)
                     + .61 * breath[i] * exp(-252*t))
            out[i] += power * pulse * (1 - exp(-2900*t))
    return [tanh(1.47 * x + .19 * b) for x, b in zip(out, breath)]


def sand():
    rng = Random(57)
    n = 725 * RATE // 1000
    rumble = noise(rng, n, 157)
    grit = noise(rng, n, 2420)
    # Groups of grains hitting the wheel arch over the softer tire bed.
    for _ in range(210):
        start = rng.randrange(n)
        strength = rng.random() ** 3
        for j in range(110):
            grit[(start+j) % n] += strength * rng.uniform(-1, 1) * exp(-j/22)
    return [tanh(2.4*r + .62*g) for r, g in zip(rumble, grit)]


def landing():
    rng = Random(81)
    n = 450 * RATE // 1000
    out = [0.] * n
    for delay, power, hz in ((0, 1, 82), (.043, .62, 132), (.126, .26, 286)):
        for i in range(round(delay * RATE), n):
            t = i/RATE - delay
            knock = sin(tau * (hz*t + .62*(1-exp(-86*t))))
            out[i] += power * (knock*exp(-19*t) + rng.uniform(-1, 1)*exp(-64*t))
    return [tanh(1.6*x) for x in out]


def write(name, samples, rms):
    mean = sum(samples)/len(samples)
    data = [x - mean for x in samples]
    if name == 'land':
        edge = RATE * .023
        data = [x * min(1, i / edge, (len(data)-1-i) / edge) for i, x in enumerate(data)]
    else:
        # Put the seam at a quiet crossing in case playback briefly stalls.
        seam = min(range(len(data)), key=lambda i: abs(data[i]) + abs(data[i-1]))
        data = data[seam:] + data[:seam]
    gain = rms / sqrt(sum(x*x for x in data)/len(data))
    pcm = [round(x*gain*32768) for x in data]
    assert max(map(abs, pcm)) < 16384
    path = HERE / f'dune_{name}.wav'
    with wave.open(str(path), 'wb') as stream:
        stream.setparams((1, 2, RATE, 0, 'NONE', ''))
        stream.writeframes(struct.pack(f'<{len(pcm)}h', *pcm))
    print(path.name, path.stat().st_size, hashlib.sha256(path.read_bytes()).hexdigest())


if __name__ == '__main__':
    write('low', engine(8), .076)
    write('high', engine(20), .078)
    write('sand', sand(), .065)
    write('land', landing(), .071)
