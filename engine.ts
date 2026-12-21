import type { Expr } from "./Formula";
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
  skill?: string;
  diagram?: [string, ...number[]];
  calculation?: Expr;
  format?: {
    code: string;
    base: string;
    alt: string;
    terms?: (Expr | string)[];
    options?: Expr[];
    panel?: import("./Formats").Panel;
  };
  visual?: { kind: string; headers: string[]; rows: (string | number)[][] };
};

export const bank = data as unknown as Question[];
const questions = new Map(bank.map((q) => [q.id, q]));
const weights = [4, 6, 10];
export const block = 5;
export const stops: readonly number[] = Object.freeze(
  weights.reduce<number[]>(
    (steps, weight) => {
      for (let i = 0; i < block; i++)
        steps.push(steps[steps.length - 1] + weight);
      return steps;
    },
    [0],
  ),
);
// Exact Build 4 manifest, in the order written to solo-v1. No arbitrary subsets.
const previousIds = [18, 19, 20].flatMap((n) =>
  Array.from(
    { length: 10 },
    (_, i) => n + "-" + String(i + 1).padStart(2, "0"),
  ),
);
const previousManifest = JSON.stringify(previousIds.map((id) => [id, 1]));
// Complete historical manifests in save order. The first 688 records are pinned at export.
const curriculumIds = [
  ...previousIds,
  ...Array.from({ length: 35 }, (_, i) => i + 1).flatMap((n) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .filter((j) => n < 18 || n > 20 || j > 10)
      .map(
        (j) => String(n).padStart(2, "0") + "-" + String(j).padStart(2, "0"),
      ),
  ),
];
const patternIds = bank.slice(0, 600).map((q) => q.id);
const formatIds = bank.slice(0, 688).map((q) => q.id);
const historical = new Map([
  [JSON.stringify(formatIds.map((id) => [id, 1])), new Set(formatIds)],
  [JSON.stringify(patternIds.map((id) => [id, 1])), new Set(patternIds)],
  [previousManifest, new Set(previousIds)],
  [JSON.stringify(curriculumIds.map((id) => [id, 1])), new Set(curriculumIds)],
]);
const versions = JSON.stringify(bank.map((q) => [q.id, q.version]));

type RecordEntry = {
  attempts: number;
  correct: number;
  // Zero means no independent success on first exposure.
  firstSuccess: number;
};

type Game = {
  mode: "main" | "skill" | "mistakes";
  won: boolean;
  recordAtStart?: number;
  ids: string[];
  index: number;
  choice: number | null;
  answers: number[];
  score: number;
  correct: number;
  lesson: number | null;
  done: boolean;
  fresh: boolean;
  assisted: boolean;
};

export type State = {
  schema: 3;
  versions: string;
  session: number;
  best: number; // Main ladder only.
  mistakesBest: number;
  previousBest: number; // Unattributed legacy high, never a target.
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
    schema: 3,
    versions,
    session: 0,
    best: 0,
    mistakesBest: 0,
    previousBest: 0,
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
  return { ...s, history, game: { ...game, fresh, assisted: false } };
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

function ladder(s: State, review: boolean) {
  const misses = s.errors.map((e) => question(e.id));
  const missed = new Set(misses.map((q) => q.id));
  const related = new Set(misses.map((q) => q.lesson));
  return weights.flatMap((_, i) => {
    const pool = bank.filter((q) => q.level === i + 1);
    check(pool.length >= block);
    if (!review) return pick(s, pool, block);
    const sameTier = new Set(
      misses.filter((q) => q.level === i + 1).map((q) => q.lesson),
    );
    const priority = (q: Question) =>
      missed.has(q.id)
        ? 0
        : sameTier.has(q.lesson)
          ? 1
          : related.has(q.lesson)
            ? 2
            : 3;
    // A transfer exercise only breaks ties among related fillers, never actual errors.
    const transfer = (q: Question) =>
      Number(
        q.id === "18-19" &&
          missed.has("18-05") &&
          !s.history[q.id] &&
          !missed.has(q.id),
      );
    return pick(s, pool, pool.length)
      .sort((a, b) => priority(a) - priority(b) || transfer(b) - transfer(a))
      .slice(0, block);
  });
}

export function bestFor(s: State, mode: Game["mode"]) {
  return mode === "main" ? s.best : mode === "mistakes" ? s.mistakesBest : 0;
}

export function markHint(s: State, id: string): State {
  const g = s.game;
  if (!g || g.done || g.assisted || g.ids[g.index] !== id) return s;
  return { ...s, game: { ...g, assisted: true } };
}

function begin(
  s: State,
  selected: Question[],
  mode: Game["mode"],
  lesson: number | null,
): State {
  return show(
    { ...s, session: s.session + 1 },
    {
      mode,
      recordAtStart: bestFor(s, mode),
      assisted: false,
      won: false,
      ids: selected.map((q) => q.id),
      index: 0,
      choice: null,
      answers: [],
      score: 0,
      correct: 0,
      lesson,
      done: false,
      fresh: false,
    },
  );
}

export function startMistakes(s: State): State {
  return s.errors.length ? begin(s, ladder(s, true), "mistakes", null) : s;
}

export function start(s: State, lesson?: number, focusId?: string): State {
  if (lesson === undefined) return begin(s, ladder(s, false), "main", null);
  const pool = bank.filter((q) => q.lesson === lesson);
  if (focusId) {
    const focus = question(focusId);
    check(focus.lesson === lesson);
    const rest = pick(
      s,
      pool.filter((q) => q.id !== focusId),
      block - 1,
    );
    return begin(
      s,
      [focus, ...rest.sort((a, b) => a.level - b.level)],
      "skill",
      lesson,
    );
  }
  const selected = pick(s, pool, block);
  selected.sort((a, b) => a.level - b.level);
  if (!stats(s, lesson).attempts && selected[0].level !== 1) {
    selected[0] = pick(
      s,
      pool.filter((q) => q.level === 1),
      1,
    )[0];
  }
  return begin(s, selected, "skill", lesson);
}

function validChoice(n: number) {
  return Number.isInteger(n) && n >= 0 && n < 4;
}

// A stale activation belongs to its original card, never to the next question.
export function submit(s: State, choice: number, questionId: string): State {
  const g = s.game;
  if (
    !g ||
    g.done ||
    g.choice !== null ||
    !validChoice(choice) ||
    g.ids[g.index] !== questionId
  )
    return s;
  const q = current(s);
  const old = s.history[q.id];
  const hit = Number(choice === q.answer);
  const score = g.score + (g.lesson === null ? hit * points(q) : 0);
  const won = !!hit && g.index === g.ids.length - 1;
  const game: Game = {
    ...g,
    choice,
    answers: [...g.answers, choice],
    score,
    correct: g.correct + hit,
    done: !hit || won,
    won,
  };
  const answered: State = {
    ...s,
    game,
    best: g.mode === "main" ? Math.max(score, s.best) : s.best,
    mistakesBest:
      g.mode === "mistakes" ? Math.max(score, s.mistakesBest) : s.mistakesBest,
    errors: hit
      ? s.errors
      : [{ id: q.id, choice }, ...s.errors.filter((e) => e.id !== q.id)],
    history: {
      ...s.history,
      [q.id]: {
        attempts: old.attempts + 1,
        correct: old.correct + hit,
        firstSuccess:
          g.fresh && !g.assisted && hit ? s.session : old.firstSuccess,
      },
    },
  };
  return game.done
    ? answered
    : show(answered, { ...game, index: g.index + 1, choice: null });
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
  const raw = JSON.parse(json);
  const legacy = raw.schema === 1;
  const shared = legacy || raw.schema === 2;
  check(shared || raw.schema === 3);
  // First validate old games against their original shared high. Never
  // infer assistance for answers already recorded in either old schema.
  const s: State = shared
    ? {
        ...raw,
        schema: 3,
        mistakesBest: 0,
        previousBest: 0,
        game:
          raw.game === null
            ? null
            : {
                ...raw.game,
                assisted: false,
                ...(legacy
                  ? {
                      mode: raw.game.lesson === null ? "main" : "skill",
                      won: false,
                    }
                  : {}),
              },
      }
    : raw;
  const previousSet = historical.get(s.versions);
  if (previousSet) {
    check([...previousSet].every((id) => questions.get(id)?.version === 1));
    check(Object.keys(s.history).every((id) => previousSet.has(id)));
    if (s.game) check(s.game.ids.every((id) => previousSet.has(id)));
    s.versions = versions;
  }
  check(s.versions === versions && natural(s.session));
  for (const n of [s.best, s.mistakesBest, s.previousBest])
    check(natural(n) && n <= 100 && n % 2 === 0);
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
    check(
      (!shared && s.session > 0 && Object.keys(s.history).length > 0) ||
        (s.session === 0 &&
          !s.best &&
          !s.mistakesBest &&
          !s.previousBest &&
          Object.keys(s.history).length === 0),
    );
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
  check(typeof g.assisted === "boolean");
  const high = shared ? s.best : bestFor(s, g.mode);
  if (legacy) check(!g.done || g.answers.length === g.ids.length);
  else {
    check(
      round
        ? g.mode === "main" || (g.mode === "mistakes" && s.errors.length > 0)
        : g.mode === "skill",
    );
    check(g.ids.length !== 1 || g.done);
    // Build 3 has no snapshot. An old finished game cannot prove a new record.
    if (g.recordAtStart !== undefined)
      check(
        natural(g.recordAtStart) &&
          g.recordAtStart <= high &&
          g.recordAtStart % 2 === 0 &&
          (g.done || Math.max(g.recordAtStart, g.score) === high),
      );
    check(typeof g.won === "boolean" && g.done === (g.choice !== null));
  }
  check(typeof g.fresh === "boolean" && s.history[current(s).id]);
  let firstMiss = -1;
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
      if (firstMiss === -1) firstMiss = i;
    }
  }
  check(score === g.score && correct === g.correct);
  // The retained game proves its own score, not the source of a higher
  // shared record. Old snapshots cannot identify a previous mode either.
  function split(state: State): State {
    if (!shared || !state.game) return state;
    const game = state.game;
    const confirmed = game.score;
    const baseline = game.recordAtStart === 0 ? 0 : confirmed;
    return {
      ...state,
      best: game.mode === "main" ? confirmed : 0,
      mistakesBest: game.mode === "mistakes" ? confirmed : 0,
      previousBest: state.best !== confirmed ? state.best : 0,
      game: { ...game, recordAtStart: baseline },
    };
  }
  if (!legacy) {
    check(
      firstMiss < 0
        ? g.done === (g.index === g.ids.length - 1 && g.choice !== null) &&
            g.won === g.done
        : g.done && !g.won && firstMiss === g.index,
    );
    check(
      shared
        ? !g.done || high >= score
        : high >= score && g.recordAtStart !== undefined,
    );
    return split(s);
  }
  check(g.answers.length < g.ids.length || s.best >= score);
  if (firstMiss >= 0) {
    // v1 allowed answering after a miss. Preserve the full legacy best and
    // history while ending the arcade replay at its first wrong choice.
    return split({
      ...s,
      best: Math.max(s.best, score),
      game: {
        ...g,
        index: firstMiss,
        choice: g.answers[firstMiss],
        answers: g.answers.slice(0, firstMiss + 1),
        score: round
          ? g.ids
              .slice(0, firstMiss)
              .reduce((sum, id) => sum + points(question(id)), 0)
          : 0,
        correct: firstMiss,
        done: true,
        fresh: false,
      },
    });
  }
  if (g.answers.length === g.ids.length)
    return split({ ...s, game: { ...g, done: true, won: true } });
  if (g.choice !== null)
    return split(show(s, { ...g, index: g.index + 1, choice: null }));
  if (g.ids.length === 1) {
    const extra = bank
      .filter((q) => q.lesson === g.lesson && q.id !== g.ids[0])
      .slice(0, block - 1);
    check(extra.length === block - 1);
    return split({
      ...s,
      game: { ...g, ids: [...g.ids, ...extra.map((q) => q.id)] },
    });
  }
  return split(s);
}
