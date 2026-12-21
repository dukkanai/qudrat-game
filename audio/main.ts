import { block, stops, type State } from "../engine";
import type { Gesture, Level } from "../soundScene";

type Game = NonNullable<State["game"]>;

export function mainLevel(g: Game): Level {
  if (g.score >= stops[2 * block]) return 2;
  return g.score >= stops[block] ? 1 : 0;
}

// Called once per saved answer. A terminal step replaces the footfall,
// even if a miss has left the player standing under an arch.
export function mainEvent(g: Game): Gesture {
  if (g.done) return g.won ? "win" : "loss";
  if (g.score === stops[block] || g.score === stops[2 * block])
    return "special";
  return g.correct % 2 === 1 ? "gain" : "move";
}
