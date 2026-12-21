import { finish } from "./ground";
import { step } from "./physics";
import type { Axle, Drive, Pedals } from "./types";

function ended(state: Drive) {
  return state.x >= finish || state.x <= -5;
}

// Both pitch and wheel angles are continuous, unwrapped radians.
function interpolate(a: Drive, b: Drive, fraction: number): Drive {
  const mix = (x: number, y: number) => x + (y - x) * fraction;
  const axle = (p: Axle, q: Axle): Axle => ({
    ...q,
    angle: mix(p.angle, q.angle),
    compression: mix(p.compression, q.compression),
    sink: mix(p.sink, q.sink),
  });
  return {
    ...b,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    pitch: mix(a.pitch, b.pitch),
    front: axle(a.front, b.front),
    rear: axle(a.rear, b.rear),
  };
}

export class Clock {
  state: Drive;
  private previous: Drive;
  private lastMs?: number;
  private remainder = 0;
  private stalled = false;

  constructor(initial: Drive) {
    this.state = this.previous = initial;
  }

  frame(
    nowMs: number,
    pedals: Pedals,
    onTick: (s: Drive) => void,
  ): Drive | null {
    if (this.stalled) return null;
    if (ended(this.state)) return this.state;
    const elapsed = nowMs - (this.lastMs ?? nowMs);
    // One tick costs 1000 units. Tolerate rounding at exact frame boundaries.
    const accumulated = this.remainder + elapsed * 60;
    const count = Math.floor((accumulated + 1e-6) / 1000);
    if (
      !Number.isFinite(elapsed) ||
      elapsed < 0 ||
      elapsed >= 100 ||
      count > 5
    ) {
      // Reject the whole frame before committing any physics or audio events.
      this.stalled = true;
      return null;
    }
    this.lastMs = nowMs;
    this.remainder = Math.max(0, accumulated - count * 1000);
    for (let i = 0; i < count; i++) {
      this.previous = this.state;
      this.state = step(this.state, pedals);
      onTick(this.state);
      if (ended(this.state)) return this.state;
    }
    return interpolate(this.previous, this.state, this.remainder / 1000);
  }
}
