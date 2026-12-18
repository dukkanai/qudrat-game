"""Generate four original, non-musical game cues using only the standard library."""
from array import array
from math import cos, exp, pi, sin, tanh, tau
from pathlib import Path
from random import Random
import sys
import wave

RATE = 24000


def render(name, duration_ms, synth):
    count = RATE * duration_ms // 1000
    samples = array("h")
    for i in range(count):
        t = i / RATE
        # Ease both edges to silence to prevent clicks.
        fade = min(1.0, i / 72, (count - 1 - i) / 360)
        level = (1 - cos(pi * fade)) / 2
        samples.append(round(15500 * level * tanh(synth(t))))
    if sys.byteorder == "big":
        samples.byteswap()
    with wave.open(str(Path(__file__).with_name(name + ".wav")), "wb") as out:
        out.setparams((1, 2, RATE, count, "NONE", "not compressed"))
        out.writeframes(samples.tobytes())


def correct(t):
    # A rising bubble pop, with a much shorter upper partial.
    phase = tau * (560 * t + 2400 * t * t)
    return exp(-16 * t) * (sin(phase) + 0.4 * exp(-55 * t) * sin(2.4 * phase))


def wrong(t):
    # Rough double buzz.
    phase = tau * (240 * t - 260 * t * t)
    pulse = (0.65 + 0.35 * cos(tau * 12 * t))
    return pulse * (sin(phase) + 0.37 * sin(3 * phase))


def win(t):
    # A short spray of bright, irregularly spaced sparks.
    return sum(0.55 * exp(-17 * (t - start)) * sin(tau * pitch * (t - start))
               for start, pitch in sparks if t >= start)


def loss(t):
    # A low thud with an airy, descending tail.
    phase = tau * (350 * t - 380 * t * t)
    return exp(-5 * t) * (sin(phase) + 0.45 * sin(2.13 * phase)
                         + 0.27 * exp(-18 * t) * rng.uniform(-1, 1))


if __name__ == "__main__":
    rng = Random(1073)
    sparks = [(i * 0.019 + rng.random() * 0.012, rng.uniform(760, 1570) + i * 44)
              for i in range(12)]
    render("correct", 140, correct)
    render("wrong", 180, wrong)
    render("win", 430, win)
    render("loss", 360, loss)
