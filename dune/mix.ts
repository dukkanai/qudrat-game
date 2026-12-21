import type { Drive } from "./types";

const unit = (value: number) => Math.min(1, Math.max(0, value));

// Targets per simulation tick, independent of player availability and wall time.
export function mix(s: Drive) {
  // 8 and 20 combustion cycles in 600 ms, two revolutions each.
  const rpm = Math.max(800, s.rpm);
  const angle = unit((rpm - 2000) / 1100) * (Math.PI / 2);
  const motor = 0.19 + 0.18 * unit(rpm / 5400) + 0.34 * s.gas;
  const { front, rear } = s;
  const load = front.load + rear.load;
  const scrub = load
    ? unit((front.load * front.scrub + rear.load * rear.scrub) / load / 8)
    : 0;
  const sink = load
    ? (front.load * front.sink + rear.load * rear.sink) / load
    : 0;
  const roll = unit(Math.hypot(s.vx, s.vy) / 18);
  const surface = s.sand === "soft" ? 1 : 0.73;
  return {
    low: motor * Math.cos(angle),
    high: motor * Math.sin(angle),
    lowRate: Math.min(2, rpm / 1600),
    highRate: Math.max(0.5, Math.min(2, rpm / 4000)),
    sand: load
      ? surface * (0.29 * Math.sqrt(roll) + (0.36 + 0.12 * sink) * scrub)
      : 0,
    sandRate: 0.72 + 0.33 * roll + 0.54 * scrub,
    land: 0.94 * Math.sqrt(unit(s.impact / 5)),
  };
}
