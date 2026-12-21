import { block, type State } from "../engine";
import type { Gesture, Level } from "../soundScene";

type Game = NonNullable<State["game"]>;

export function mistakesLevel(g: Game): Level {
  if (g.index < block) return 0;
  return g.index < 2 * block ? 1 : 2;
}

// submit advances the card on success, but keeps the last card at either ending.
export function mistakesEvent(g: Game): Gesture {
  if (g.done) return g.won ? "win" : "loss";
  if (g.index === block) return "move";
  if (g.index === 2 * block) return "special";
  return "gain";
}
