import { bank, type Question, type State } from "../engine";
import { analyze, type Block } from "./physics";

// Each question costs one turn, including misses. The level is the mass of
// the earned block. Tower height is independent of the solo points table.
const perLevel = 5;
export const TURNS = 3 * perLevel;
export const STEP = 10;
export const REACH = 60;

type Ticket = { card: string; version: number; choice: number | null };
export type Tower = Ticket & {
  schema: 1;
  phase: "question" | "feedback" | "placing" | "collapsed" | "complete";
  turn: number;
  x: number;
  blocks: Block[];
  best: number;
  past: Ticket[];
  recent: string[];
};
export type TowerAction =
  { choice: number } | { x: number } | "continue" | "place" | "replay";

const byId = new Map(bank.map((q) => [q.id, q]));
export const level = (turn: number) => 1 + Math.floor(turn / perLevel);
const terminal = (t: Tower) =>
  t.phase === "collapsed" || t.phase === "complete";
const top = (blocks: readonly Block[]) => blocks.at(-1)?.x ?? 0;

export function height(t: Tower) {
  // Keep the entire failed placement for the collapse animation only.
  return t.blocks.length - Number(t.phase === "collapsed");
}

export function limits(t: Tower) {
  const center = top(t.blocks);
  return { min: center - REACH, max: center + REACH };
}

// A warning still permits a landing. Test every available position because
// different contacts can constrain the new block from opposite sides.
export function hasLanding(blocks: readonly Block[], mass: number) {
  const center = top(blocks);
  for (let x = center - REACH; x <= center + REACH; x += STEP) {
    if (analyze([...blocks, { x, mass }]).status !== "falling") return true;
  }
  return false;
}

export function candidate(t: Tower): Block {
  return { x: t.x, mass: level(t.turn) };
}

export function towerQuestion(t: Tower): Question | null {
  if (terminal(t)) return null;
  const q = byId.get(t.card);
  if (!q || q.version !== t.version || q.level !== level(t.turn))
    throw new Error("تعذّر استعادة سؤال البرج.");
  return q;
}

// The first block starts centred. Later releases drift two or three steps,
// changing sides every four blocks. A miss never moves the next starting point.
function initialX(blocks: Block[]) {
  const n = blocks.length;
  if (!n) return 0;
  const direction = Math.floor((n - 1) / 4) % 2 ? -1 : 1;
  return top(blocks) + direction * (n % 2 ? 2 : 3) * STEP;
}

type Draw = (turn: number, used: string[]) => Question;

function draw(solo?: State): Draw {
  return (turn, used) => {
    const active = solo?.game;
    const skip = new Set(used);
    if (active && !active.done) active.ids.forEach((id) => skip.add(id));
    const pool = bank.filter((q) => q.level === level(turn) && !skip.has(q.id));
    if (!pool.length) throw new Error("لا يتوفر سؤال لهذا المستوى.");
    return pool[Math.floor(Math.random() * pool.length)];
  };
}

function begin(best: number, recent: string[], take: Draw): Tower {
  const q = take(0, recent);
  return {
    schema: 1,
    phase: "question",
    turn: 0,
    card: q.id,
    version: q.version,
    choice: null,
    x: 0,
    blocks: [],
    best,
    past: [],
    recent,
  };
}

export function startTower(solo?: State) {
  return begin(0, [], draw(solo));
}

function seen(t: Tower) {
  return [...t.recent, ...t.past.map((p) => p.card), t.card];
}

function advance(t: Tower, take: Draw): Tower {
  let { blocks, best } = t;
  if (t.phase === "placing") {
    blocks = [...blocks, candidate(t)];
    if (analyze(blocks).status === "falling")
      return { ...t, phase: "collapsed", blocks };
    best = Math.max(best, blocks.length);
  }
  const turn = t.turn + 1;
  if (turn === TURNS) return { ...t, phase: "complete", blocks, best };
  const q = take(turn, seen(t));
  const { card, version, choice } = t;
  return {
    ...t,
    phase: "question",
    turn,
    card: q.id,
    version: q.version,
    choice: null,
    x: initialX(blocks),
    blocks,
    best,
    past: [...t.past, { card, version, choice }],
  };
}

export function towerStep(t: Tower, a: TowerAction, solo?: State): Tower {
  if (terminal(t))
    return a === "replay"
      ? begin(t.best, seen(t).slice(-TURNS), draw(solo))
      : t;
  if (t.phase === "question" && typeof a === "object" && "choice" in a) {
    const q = towerQuestion(t)!;
    const choice = a.choice;
    if (!Number.isInteger(choice) || choice < 0 || choice >= q.choices.length)
      return t;
    return {
      ...t,
      choice,
      phase: choice === q.answer ? "placing" : "feedback",
    };
  }
  if (t.phase === "placing" && typeof a === "object" && "x" in a) {
    const { min, max } = limits(t);
    const x = a.x;
    if (
      Number.isInteger(x) &&
      x !== t.x &&
      x >= min &&
      x <= max &&
      x % STEP === 0
    )
      return { ...t, x };
  }
  if (
    (t.phase === "placing" && a === "place") ||
    (t.phase === "feedback" && a === "continue")
  )
    return advance(t, draw(solo));
  return t;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("تعذّر التحقق من البرج المحفوظ.");
}

// Use the original draws, never random replacements. Replay the answers and
// horizontal positions to verify every mass, support, phase and earned height.
export function restoreTower(raw: unknown): Tower {
  const t = raw as Tower;
  check(t?.schema === 1 && Array.isArray(t.past) && t.past.length < TURNS);
  check(
    t.turn === t.past.length &&
      Array.isArray(t.blocks) &&
      t.blocks.length <= TURNS,
  );
  check(Number.isInteger(t.best) && t.best >= 0 && t.best <= TURNS);
  check(
    Array.isArray(t.recent) &&
      t.recent.length <= TURNS &&
      new Set(t.recent).size === t.recent.length &&
      t.recent.every((id) => byId.has(id)),
  );
  const tickets = [...t.past, t];
  const take: Draw = (turn, used) => {
    const ticket = tickets[turn];
    const q = byId.get(ticket?.card);
    check(
      q &&
        q.version === ticket.version &&
        q.level === level(turn) &&
        !used.includes(q.id),
    );
    return q;
  };
  let rebuilt = begin(t.best, t.recent, take);
  for (const [turn, ticket] of tickets.entries()) {
    check(rebuilt.turn === turn && rebuilt.phase === "question");
    const committed = turn < t.turn || terminal(t);
    if (ticket.choice === null) {
      check(!committed);
      break;
    }
    rebuilt = towerStep(rebuilt, { choice: ticket.choice });
    check(rebuilt.phase === "placing" || rebuilt.phase === "feedback");
    if (rebuilt.phase === "placing") {
      const x = committed ? t.blocks[rebuilt.blocks.length]?.x : t.x;
      rebuilt = towerStep(rebuilt, { x });
      check(rebuilt.x === x);
    }
    if (committed) rebuilt = advance(rebuilt, take);
  }
  check(
    rebuilt.phase === t.phase && rebuilt.x === t.x && rebuilt.best === t.best,
  );
  check(
    rebuilt.blocks.length === t.blocks.length &&
      rebuilt.blocks.every(
        (b, i) => b.x === t.blocks[i]?.x && b.mass === t.blocks[i].mass,
      ),
  );
  return rebuilt;
}
