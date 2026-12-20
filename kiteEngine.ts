import { bank, type Question, type State } from "./engine";

export type Wind = "up" | "down";
export type Move = "release" | "tighten";
export const target = 14;
export const effects = {
  release: { up: 5, down: -4 },
  tighten: { up: 1, down: 3 },
};
export const protectedDrop = -2;
export type KiteAction =
  | Move
  | "skip"
  | "continue"
  | "peek"
  | "toggle"
  | "replay"
  | "new"
  | { choice: number }
  | { level: number };
type Phase =
  "play" | "offer" | "question" | "feedback" | "won" | "lost" | "blocked";
export type Kite = {
  schema: 1;
  winds: Wind[];
  moves: Move[];
  height: number;
  practice: boolean;
  phase: Phase;
  card: string | null;
  version: number | null;
  choice: number | null;
  preview: "none" | "ready" | "shown" | "used";
  shield: "none" | "ready" | "armed" | "used";
  peekAt: number | null;
  protectedAt: number | null;
  last: { from: number; protected: boolean } | null;
  best: number | null;
  boostedBest: number | null;
};

function shuffle() {
  const winds: Wind[] = ["up", "up", "up", "down", "down"];
  for (let i = winds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [winds[i], winds[j]] = [winds[j], winds[i]];
  }
  return winds;
}
export function startKite(
  winds = shuffle(),
  practice = false,
  best: number | null = null,
  boostedBest: number | null = null,
): Kite {
  return {
    schema: 1,
    winds,
    moves: [],
    height: 0,
    practice,
    phase: "play",
    card: null,
    version: null,
    choice: null,
    preview: "none",
    shield: "none",
    peekAt: null,
    protectedAt: null,
    last: null,
    best,
    boostedBest,
  };
}
function active(s: State) {
  return s.game !== null && !s.game.done;
}
function eligible(s: State) {
  return active(s) ? [] : bank.filter((q) => s.history[q.id]?.attempts > 0);
}
export function availableLevels(k: Kite, s: State) {
  return k.phase === "offer"
    ? Array.from(new Set(eligible(s).map((q) => q.level))).sort()
    : [];
}
export function kiteQuestion(k: Kite) {
  return k.phase === "blocked"
    ? null
    : (bank.find((q) => q.id === k.card && q.version === k.version) ?? null);
}
export function remaining(k: Kite) {
  const pending = k.winds.slice(k.moves.length);
  const up = pending.filter((w) => w === "up").length;
  return { up, down: pending.length - up };
}
export function canPeek(k: Kite) {
  const { up, down } = remaining(k);
  return k.phase === "play" && k.preview === "ready" && up > 0 && down > 0;
}
export function boosted(k: Kite) {
  return k.peekAt !== null || k.protectedAt !== null;
}
function move(k: Kite, m: Move, offer: boolean): Kite {
  const index = k.moves.length;
  const w = k.winds[index];
  const guarded = k.shield === "armed" && m === "release" && w === "down";
  const height = Math.max(
    0,
    k.height + (guarded ? protectedDrop : effects[m][w]),
  );
  const moves = [...k.moves, m];
  const phase =
    height >= target
      ? "won"
      : moves.length === k.winds.length
        ? "lost"
        : moves.length === 2 && !k.practice && offer
          ? "offer"
          : "play";
  const next: Kite = {
    ...k,
    moves,
    height,
    phase,
    last: { from: k.height, protected: guarded },
    preview: k.preview === "shown" ? "used" : k.preview,
    shield: guarded ? "used" : k.shield,
    protectedAt: guarded ? index : k.protectedAt,
  };
  if (phase === "won" && !k.practice) {
    const key = boosted(next) ? "boostedBest" : "best";
    next[key] = Math.min(k[key] ?? moves.length, moves.length);
  }
  return next;
}
function ask(k: Kite, q: Question): Kite {
  return { ...k, phase: "question", card: q.id, version: q.version };
}
function answer(k: Kite, choice: number): Kite {
  const q = kiteQuestion(k);
  if (
    !q ||
    !Number.isInteger(choice) ||
    choice < 0 ||
    choice >= q.choices.length
  )
    return k;
  const correct = choice === q.answer;
  return {
    ...k,
    phase: "feedback",
    choice,
    preview: correct && q.level !== 2 ? "ready" : "none",
    shield: correct && q.level !== 1 ? "ready" : "none",
  };
}
function peek(k: Kite): Kite {
  return canPeek(k) ? { ...k, preview: "shown", peekAt: k.moves.length } : k;
}
function toggle(k: Kite): Kite {
  return k.shield === "ready" || k.shield === "armed"
    ? { ...k, shield: k.shield === "armed" ? "ready" : "armed" }
    : k;
}
export function kiteStep(k: Kite, a: KiteAction, s: State): Kite {
  if (k.phase === "won" || k.phase === "lost") {
    if (a === "new" || a === "replay")
      return startKite(
        a === "new" ? shuffle() : k.winds,
        a === "replay",
        k.best,
        k.boostedBest,
      );
    return k;
  }
  if (k.phase === "play") {
    if (a === "peek") return peek(k);
    if (a === "toggle") return toggle(k);
    if (a === "release" || a === "tighten")
      return move(
        k,
        a,
        // Offer only a usable reward. Rebuilding older flights in restoreKite
        // still honours any card that was already offered or answered.
        k.moves.length === 1 &&
          !k.practice &&
          k.winds.slice(2).includes("down") &&
          eligible(s).length > 0,
      );
    return k;
  }
  if (a === "skip" && k.phase === "blocked" && k.choice !== null)
    return { ...k, phase: "play" };
  if (a === "skip" && k.phase !== "feedback")
    return {
      ...k,
      phase: "play",
      card: null,
      version: null,
      choice: null,
      preview: "none",
      shield: "none",
    };
  if (active(s)) return k;
  if (k.phase === "offer" && typeof a === "object" && "level" in a) {
    const pool = eligible(s).filter((q) => q.level === a.level);
    return pool.length
      ? ask(k, pool[Math.floor(Math.random() * pool.length)])
      : k;
  }
  if (k.phase === "question" && typeof a === "object" && "choice" in a)
    return answer(k, a.choice);
  if (k.phase === "feedback" && a === "continue")
    return { ...k, phase: "play" };
  return k;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("تعذّر التحقق من حفظ خيط الريح");
}

// Rebuild every outcome from the deck, choices and the two optional use positions.
// Only the two personal records survive between flights.
export function restoreKite(raw: string, s: State): Kite {
  const k: Kite = JSON.parse(raw);
  check(
    k?.schema === 1 &&
      typeof k.practice === "boolean" &&
      Array.isArray(k.winds) &&
      k.winds.length === 5 &&
      k.winds.filter((w) => w === "up").length === 3 &&
      k.winds.filter((w) => w === "down").length === 2,
  );
  check(Array.isArray(k.moves) && k.moves.length <= 5);
  for (const record of [k.best, k.boostedBest])
    check(record === null || [3, 4, 5].includes(record));
  let rebuilt = startKite(k.winds, k.practice, k.best, k.boostedBest);
  const paused = ["offer", "question", "feedback"].includes(k.phase);
  const card = kiteQuestion(k);
  if (k.card !== null) check(card);
  for (const m of k.moves) {
    check(rebuilt.phase === "play" && (m === "release" || m === "tighten"));
    const i = rebuilt.moves.length;
    if (k.peekAt === i) rebuilt = peek(rebuilt);
    if (
      k.protectedAt === i ||
      (k.shield === "armed" &&
        i === k.moves.length - 1 &&
        (k.phase === "won" || k.phase === "lost"))
    )
      rebuilt = toggle(rebuilt);
    rebuilt = move(rebuilt, m, paused || !!card);
    if (rebuilt.phase === "offer" && card) {
      rebuilt = ask(rebuilt, card);
      if (k.choice !== null) {
        rebuilt = answer(rebuilt, k.choice);
        check(rebuilt.phase === "feedback");
        if (k.phase !== "feedback") rebuilt = { ...rebuilt, phase: "play" };
      }
    }
  }
  if (rebuilt.phase === "play") {
    if (k.peekAt === k.moves.length) rebuilt = peek(rebuilt);
    if (k.shield === "armed") rebuilt = toggle(rebuilt);
  }
  for (const field of Object.keys(rebuilt) as (keyof Kite)[])
    check(JSON.stringify(k[field]) === JSON.stringify(rebuilt[field]));
  if (paused && active(s)) return { ...rebuilt, phase: "blocked" };
  if (
    (k.phase === "offer" && !eligible(s).length) ||
    (k.phase === "question" && card && !s.history[card.id]?.attempts)
  )
    return kiteStep(rebuilt, "skip", s);
  return rebuilt;
}
