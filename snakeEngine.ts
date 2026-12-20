import { bank, type Question } from "./engine";

export const side = 6;
export const finish = side * side;
export const links = [
  { from: 3, to: 15 },
  { from: 7, to: 19 },
  { from: 23, to: 35 },
  { from: 16, to: 4 },
  { from: 29, to: 17 },
  { from: 33, to: 21 },
] as const;

export function cell(position: number) {
  const row = side - 1 - Math.floor((position - 1) / side);
  const offset = (position - 1) % side;
  return { row, col: row % 2 === 0 ? offset : side - 1 - offset };
}

export type SnakeMove = {
  from: number;
  landed: number;
  to: number;
  kind: "ladder" | "snake" | "step" | "stay";
};

export type Snake = {
  schema: 1;
  phase: "question" | "feedback" | "won";
  position: number;
  card: string;
  version: number;
  choice: number | null;
  last: SnakeMove | null;
  seen: string[];
  origin: number;
  answers: number[];
  turns: number;
  correct: number;
};

export function moveSnake(
  from: number,
  weight: number,
  correct: boolean,
): SnakeMove {
  if (!correct || from === finish)
    return { from, landed: from, to: from, kind: "stay" };
  const landed = Math.min(finish, from + weight);
  const to = links.find((link) => link.from === landed)?.to ?? landed;
  return {
    from,
    landed,
    to,
    kind: to === landed ? "step" : to > landed ? "ladder" : "snake",
  };
}

const byId = new Map(bank.map((q) => [q.id, q]));
export function snakeQuestion(s: Snake): Question {
  const q = byId.get(s.card);
  if (!q || q.version !== s.version) throw new Error("تعذّر استعادة السؤال");
  return q;
}

function draw(seen: string[], excluded: readonly string[]) {
  const skip = new Set(excluded);
  const eligible = bank.filter((q) => !skip.has(q.id));
  if (!eligible.length) throw new Error("لا يوجد سؤال متاح");
  const used = new Set(seen);
  let pool = eligible.filter((q) => !used.has(q.id));
  if (!pool.length) {
    // Avoid repeating the last card at the boundary between two cycles.
    pool =
      eligible.length === 1
        ? eligible
        : eligible.filter((q) => q.id !== seen[seen.length - 1]);
    seen = [];
  }
  const q = pool[Math.floor(Math.random() * pool.length)];
  return { card: q.id, version: q.version, seen: [...seen, q.id] };
}

export function startSnake(excluded: readonly string[] = []): Snake {
  return {
    schema: 1,
    phase: "question",
    position: 1,
    turns: 0,
    origin: 1,
    answers: [],
    correct: 0,
    choice: null,
    last: null,
    ...draw([], excluded),
  };
}

export function answerSnake(s: Snake, choice: number): Snake {
  if (s.phase !== "question" || !Number.isInteger(choice)) return s;
  const q = snakeQuestion(s);
  if (choice < 0 || choice >= q.choices.length) return s;
  const right = choice === q.answer;
  const last = moveSnake(s.position, q.level, right);
  return {
    ...s,
    choice,
    answers: [...s.answers, choice],
    last,
    position: last.to,
    phase: last.to === finish ? "won" : "feedback",
    turns: s.turns + 1,
    correct: s.correct + Number(right),
  };
}

export function nextSnake(s: Snake, excluded: readonly string[] = []): Snake {
  if (s.phase !== "feedback") return s;
  const card = draw(s.seen, excluded);
  return {
    ...s,
    phase: "question",
    choice: null,
    last: null,
    ...card,
    ...(card.seen.length === 1 ? { origin: s.position, answers: [] } : {}),
  };
}

// Wrong answers leave the piece fixed. Compute the reachable squares after
// exactly n correct answers, stopping once another step yields the same set.
function reachable(position: number, count: number) {
  let cells = new Set([1]);
  const levels = new Set(bank.map((q) => q.level));
  for (let i = 0; i < count; i++) {
    const next = new Set<number>();
    for (const from of cells)
      for (const level of levels) {
        const to = moveSnake(from, level, true).to;
        if (to !== finish) next.add(to);
      }
    if (next.size === cells.size && [...next].every((n) => cells.has(n))) break;
    cells = next;
  }
  return cells.has(position);
}

export function restoreSnake(raw: unknown): Snake | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const s = raw as Snake;
  const q = byId.get(s.card);
  if (
    s.schema !== 1 ||
    !q ||
    s.version !== q.version ||
    !Number.isSafeInteger(s.turns) ||
    !Number.isSafeInteger(s.correct) ||
    s.correct < 0 ||
    s.correct > s.turns ||
    !Array.isArray(s.seen) ||
    s.seen.length > bank.length ||
    s.seen.length > s.turns + Number(s.phase === "question") ||
    s.seen[s.seen.length - 1] !== q.id ||
    new Set(s.seen).size !== s.seen.length ||
    !s.seen.every((id) => byId.has(id))
  )
    return null;
  // Replay the actual weights in this draw cycle. Keeping a checkpoint
  // bounds the local log even for a game lasting longer than the bank.
  const playing = s.phase === "question";
  if (
    !Array.isArray(s.answers) ||
    s.answers.length !== s.seen.length - Number(playing)
  )
    return null;
  let position = s.origin,
    correct = 0;
  let last: SnakeMove | null = null;
  for (const [index, answer] of s.answers.entries()) {
    const card = byId.get(s.seen[index])!;
    if (
      position === finish ||
      !Number.isInteger(answer) ||
      answer < 0 ||
      answer >= card.choices.length
    )
      return null;
    const right = answer === card.answer;
    correct += Number(right);
    last = moveSnake(position, card.level, right);
    position = last.to;
  }
  const earlier = s.correct - correct;
  if (
    earlier < 0 ||
    earlier > s.turns - s.answers.length ||
    !reachable(s.origin, earlier) ||
    s.position !== position
  )
    return null;
  if (playing)
    return s.last === null && s.choice === null && position !== finish
      ? s
      : null;
  if (
    !last ||
    s.choice !== s.answers.at(-1) ||
    s.last?.from !== last.from ||
    s.last.landed !== last.landed ||
    s.last.to !== last.to ||
    s.last.kind !== last.kind ||
    s.phase !== (position === finish ? "won" : "feedback")
  )
    return null;
  return s;
}
