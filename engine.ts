import data from "./bank.json";

export type Question = {
  id: string;
  version: number;
  lesson: number;
  level: number;
  prompt: string;
  choices: string[];
  answer: number;
  explanations: string[];
  visual?: { kind: string; headers: string[]; rows: (string | number)[][] };
};

export const bank = data as Question[];
const questions = new Map(bank.map((q) => [q.id, q]));
const weights = [4, 6, 10];
const block = 5;
const versions = JSON.stringify(bank.map((q) => [q.id, q.version]));

type RecordEntry = {
  attempts: number;
  correct: number;
  // Zero means no independent success on first exposure.
  firstSuccess: number;
};

type Game = {
  ids: string[];
  index: number;
  choice: number | null;
  answers: number[];
  score: number;
  correct: number;
  lesson: number | null;
  done: boolean;
  fresh: boolean;
};

export type State = {
  schema: 1;
  versions: string;
  session: number;
  best: number;
  errors: { id: string; choice: number }[];
  history: Record<string, RecordEntry>;
  game: Game | null;
};

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("تعذّر التحقق من بيانات اللعب");
}

function question(id: string) {
  const q = questions.get(id);
  check(q);
  return q;
}

export function points(q: Question) {
  return weights[q.level - 1];
}

export function initial(): State {
  return {
    schema: 1,
    versions,
    session: 0,
    best: 0,
    errors: [],
    history: {},
    game: null,
  };
}

export function current(s: State) {
  check(s.game);
  return question(s.game.ids[s.game.index]);
}

function show(s: State, game: Game): State {
  const id = game.ids[game.index];
  const fresh = !s.history[id];
  const history = fresh
    ? { ...s.history, [id]: { attempts: 0, correct: 0, firstSuccess: 0 } }
    : s.history;
  return { ...s, history, game: { ...game, fresh } };
}

function pick(s: State, pool: Question[], count: number) {
  check(pool.length >= count);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // Prefer unseen questions and then the least repeated ones, randomizing ties.
  const rank = (q: Question) => s.history[q.id]?.attempts ?? -1;
  return pool.sort((a, b) => rank(a) - rank(b)).slice(0, count);
}

export function start(s: State, lesson?: number, excludeId?: string): State {
  let selected: Question[];
  if (lesson === undefined) {
    check(excludeId === undefined);
    selected = weights.flatMap((_, i) =>
      pick(
        s,
        bank.filter((q) => q.level === i + 1),
        block,
      ),
    );
  } else {
    if (excludeId !== undefined) check(question(excludeId).lesson === lesson);
    const pool = bank.filter((q) => q.lesson === lesson && q.id !== excludeId);
    selected = pick(s, pool, excludeId === undefined ? block : 1);
    selected.sort((a, b) => a.level - b.level);
    if (
      !stats(s, lesson).attempts &&
      excludeId === undefined &&
      selected[0].level !== 1
    ) {
      selected[0] = pick(
        s,
        pool.filter((q) => q.level === 1),
        1,
      )[0];
    }
  }
  return show(
    { ...s, session: s.session + 1 },
    {
      ids: selected.map((q) => q.id),
      index: 0,
      choice: null,
      answers: [],
      score: 0,
      correct: 0,
      lesson: lesson ?? null,
      done: false,
      fresh: false,
    },
  );
}

function validChoice(n: number) {
  return Number.isInteger(n) && n >= 0 && n < 4;
}

export function submit(s: State, choice: number): State {
  const g = s.game;
  if (!g || g.done || g.choice !== null || !validChoice(choice)) return s;
  const q = current(s);
  const old = s.history[q.id];
  const hit = Number(choice === q.answer);
  const score = g.score + (g.lesson === null ? hit * points(q) : 0);
  const finished = g.lesson === null && g.index === g.ids.length - 1;
  return {
    ...s,
    game: {
      ...g,
      choice,
      answers: [...g.answers, choice],
      score,
      correct: g.correct + hit,
    },
    best: finished ? Math.max(score, s.best) : s.best,
    errors: hit
      ? s.errors
      : [{ id: q.id, choice }, ...s.errors.filter((e) => e.id !== q.id)],
    history: {
      ...s.history,
      [q.id]: {
        attempts: old.attempts + 1,
        correct: old.correct + hit,
        firstSuccess: g.fresh && hit ? s.session : old.firstSuccess,
      },
    },
  };
}

export function next(s: State): State {
  const g = s.game;
  if (!g || g.done || g.choice === null) return s;
  if (g.index + 1 === g.ids.length) return { ...s, game: { ...g, done: true } };
  return show(s, { ...g, index: g.index + 1, choice: null });
}

export function stats(s: State, lesson: number) {
  let attempts = 0,
    correct = 0,
    distinct = 0;
  const sessions = new Set<number>();
  for (const [id, entry] of Object.entries(s.history)) {
    if (question(id).lesson !== lesson) continue;
    attempts += entry.attempts;
    correct += entry.correct;
    if (entry.firstSuccess) {
      distinct++;
      sessions.add(entry.firstSuccess);
    }
  }
  const label =
    distinct >= 6 && sessions.size >= 2
      ? "متقن"
      : distinct >= 3
        ? "جيّد"
        : attempts
          ? "قيد التدريب"
          : "لم يُقيّم بعد";
  return { attempts, correct, label };
}

function natural(n: number) {
  return Number.isSafeInteger(n) && n >= 0;
}

export function restore(json: string): State {
  const s: State = JSON.parse(json);
  check(s.schema === 1 && s.versions === versions && natural(s.session));
  check(natural(s.best) && s.best <= 100 && s.best % 2 === 0);
  check(
    typeof s.history === "object" && !Array.isArray(s.history) && s.history,
  );
  check(
    Array.isArray(s.errors) &&
      new Set(s.errors.map((e) => e.id)).size === s.errors.length,
  );
  for (const e of s.errors) {
    check(validChoice(e.choice) && question(e.id).answer !== e.choice);
    check(s.history[e.id].attempts > s.history[e.id].correct);
  }
  for (const [id, h] of Object.entries(s.history)) {
    question(id);
    check(
      natural(h.attempts) &&
        h.attempts <= s.session &&
        natural(h.correct) &&
        h.correct <= h.attempts,
    );
    check(
      natural(h.firstSuccess) &&
        h.firstSuccess <= s.session &&
        (!h.firstSuccess || h.correct),
    );
    check(h.attempts === h.correct || s.errors.some((e) => e.id === id));
  }
  const g = s.game;
  if (g === null) {
    check(s.session === 0 && !s.best && Object.keys(s.history).length === 0);
    return s;
  }
  check(
    s.session > 0 &&
      Array.isArray(g.ids) &&
      new Set(g.ids).size === g.ids.length,
  );
  const round = g.lesson === null;
  check(
    round
      ? g.ids.length === weights.length * block
      : [1, block].includes(g.ids.length),
  );
  check(
    natural(g.index) && g.index < g.ids.length && typeof g.done === "boolean",
  );
  check(
    Array.isArray(g.answers) &&
      g.answers.length === g.index + Number(g.choice !== null),
  );
  check(g.choice === null || g.choice === g.answers[g.index]);
  check(!g.done || g.answers.length === g.ids.length);
  check(typeof g.fresh === "boolean" && s.history[current(s).id]);
  let score = 0,
    correct = 0;
  for (const [i, id] of g.ids.entries()) {
    const q = question(id);
    check(
      round ? q.level === 1 + Math.floor(i / block) : q.lesson === g.lesson,
    );
    if (i >= g.answers.length) continue;
    check(validChoice(g.answers[i]));
    if (g.answers[i] === q.answer) {
      check(s.history[id].correct > 0);
      correct++;
      if (round) score += points(q);
    } else {
      check(s.errors.some((e) => e.id === id && e.choice === g.answers[i]));
    }
  }
  check(score === g.score && correct === g.correct);
  check(g.answers.length < g.ids.length || s.best >= score);
  return s;
}
