import type { State } from "../engine";
import type { Gesture, Level } from "../soundScene";

type Game = NonNullable<State["game"]>;

export function skillLevel(g: Game): Level {
  if (g.index === g.ids.length - 1) return 2;
  return g.index >= Math.floor(g.ids.length / 2) ? 1 : 0;
}

// A saved hit has already advanced the card. Underline the final prompt,
// reserving the pencil case and eraser for the two possible endings.
export function skillEvent(g: Game): Gesture {
  if (g.done) return g.won ? "win" : "loss";
  if (skillLevel(g) === 2) return "special";
  return g.index % 2 === 0 ? "move" : "gain";
}
