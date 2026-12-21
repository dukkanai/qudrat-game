import AsyncStorage from "@react-native-async-storage/async-storage";
import { read, write } from "./storage";
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
import {
  bank,
  bestFor,
  markHint,
  current,
  initial,
  points,
  restore,
  start,
  startMistakes,
  stats,
  submit,
  State,
} from "./engine";

function play(state: State, hit: boolean) {
  const q = current(state);
  return submit(state, hit ? q.answer : (q.answer + 1) % 4, q.id);
}

function resume(s: State) {
  const restored = restore(JSON.stringify(s));
  expect(restored).toEqual(s);
  return restored;
}

function savedV1(s: State) {
  const game = s.game ? (({ mode, won, ...old }) => old)(s.game) : null;
  return JSON.stringify({ ...s, schema: 1, game });
}

test.each(["main", "mistakes"])(
  "سلم المئة والفوز دون تكرار السؤال أو الاعتماد %s",
  (mode) => {
    let s =
      mode === "main"
        ? start(resume(initial()))
        : startMistakes(play(start(initial()), false));
    expect(s.game!.mode).toBe(mode);
    expect(new Set(s.game!.ids).size).toBe(15);
    let score = 0;
    for (let i = 0; i < 15; i++) {
      const q = current(s);
      const weight = [4, 6, 10][Math.floor(i / 5)];
      expect(points(q)).toBe(weight);
      score += weight;
      s = resume(play(s, true));
      expect(submit(s, (q.answer + 1) % 4, q.id)).toBe(s);
      expect(s.game).toMatchObject({
        index: Math.min(i + 1, 14),
        score,
        won: i === 14,
        done: i === 14,
        choice: i === 14 ? q.answer : null,
      });
    }
    expect(bestFor(s, s.game!.mode)).toBe(100);
    expect(play(s, true)).toBe(s);
    expect(play(start(s), false).best).toBe(mode === "main" ? 100 : 0);
  },
);

test.each(["main", "mistakes", "skill"])(
  "أي خطأ ينهي الجولة ويحفظ الاختيار والرصيد في كل موضع %s",
  (mode) => {
    const seed =
      mode === "main"
        ? start(initial())
        : mode === "mistakes"
          ? startMistakes(play(start(initial()), false))
          : start(initial(), 20);
    for (let i = 0; i < seed.game!.ids.length; i++) {
      let s = seed;
      for (let j = 0; j < i; j++) s = play(s, true);
      const q = current(s);
      const choice = (q.answer + 2) % 4;
      const lost = resume(submit(s, choice, q.id));
      expect(lost.game).toMatchObject({
        index: i,
        done: true,
        won: false,
        choice,
        correct: i,
        score: s.game!.score,
      });
      expect(bestFor(lost, lost.game!.mode)).toBe(s.game!.score);
      expect(lost.errors[0]).toEqual({ id: q.id, choice });
      expect(lost.errors.filter((e) => e.id === q.id)).toHaveLength(1);
      expect(play(lost, true)).toBe(lost);
    }
  },
);

test("أخطائي مغلقة دون أخطاء وتبدأ بالخطأ ثم المهارة ذاتها في كل مستوى", () => {
  const empty = initial();
  expect(startMistakes(empty)).toBe(empty);
  const lost = play(start(empty), false);
  const question = current(lost);
  const game = resume(startMistakes(lost));
  expect(current(game).id).toBe(question.id);
  for (const tier of [1, 2, 3]) {
    const related = bank.filter(
      (q) => q.lesson === question.lesson && q.level === tier,
    );
    const ids = game.game!.ids.slice((tier - 1) * 5, tier * 5);
    const focus = ids.slice(0, Math.min(5, related.length));
    expect(new Set(focus).size).toBe(Math.min(5, related.length));
    for (const id of focus) expect(related.map((q) => q.id)).toContain(id);
  }
  expect(play(game, true).history[question.id].firstSuccess).toBe(0);
});

test("تعطى الأولوية لكل أخطاء المستوى حتى مع اختلاف توزيعها", () => {
  const s = start(initial());
  for (const q of bank.filter(
    (q) => q.level === 1 || q.id.endsWith("05") || q.id.endsWith("10"),
  )) {
    s.history[q.id] = { attempts: 1, correct: 0, firstSuccess: 0 };
    s.errors.push({ id: q.id, choice: (q.answer + 1) % 4 });
  }
  const game = resume(startMistakes(s));
  for (const level of [1, 2, 3]) {
    const ids = game.game!.ids.slice((level - 1) * 5, level * 5);
    const errors = bank.filter(
      (q) => q.level === level && s.errors.some((e) => e.id === q.id),
    );
    expect(ids.filter((id) => errors.some((q) => q.id === id))).toHaveLength(
      Math.min(5, errors.length),
    );
  }
});

test("التدريب يبدأ بالسهل والإتقان يستلزم أسئلة جديدة في جلستين", () => {
  let s = start(initial(), 18);
  expect(current(s).level).toBe(1);
  const ids = s.game!.ids;
  expect(ids).toHaveLength(5);
  for (let i = 0; i < 5; i++) s = play(s, true);
  expect(s.game).toMatchObject({ done: true, won: true, score: 0 });
  expect(stats(s, 18)).toEqual({ attempts: 5, correct: 5, label: "جيّد" });
  s = start(resume(s), 18);
  expect(s.game!.ids.every((id) => !ids.includes(id))).toBe(true);
  s = resume(play(s, true));
  expect(stats(s, 18).label).toBe("متقن");
  expect(stats(s, 19).attempts).toBe(0);
  expect(s.best).toBe(0);
});

test("يرفض المعطيات الفاسدة والحالات المستحيلة", () => {
  const s = start(initial());
  for (const n of [NaN, -1, 0.1, 4])
    expect(submit(s, n, current(s).id)).toBe(s);
  expect(() => start(s, 77)).toThrow();
  for (const patch of [
    { versions: "old" },
    { schema: 4 },
    { errors: [{}] },
    ...[
      { mode: "mistakes" },
      { mode: "skill" },
      { score: 4 },
      { ids: [] },
      { won: true },
      { choice: 0 },
      { done: true },
    ].map((fields) => ({ game: { ...s.game, ...fields } })),
  ]) {
    expect(() => restore(JSON.stringify({ ...s, ...patch }))).toThrow();
  }
  const lost = play(s, false);
  expect(() =>
    restore(JSON.stringify({ ...lost, game: { ...lost.game, won: true } })),
  ).toThrow();
});

test("استعادة الإصدار الأول دون تكرار اعتماد الإجابة الصحيحة", () => {
  expect(restore(savedV1(initial()))).toEqual(initial());
  const s = start(initial());
  expect(restore(savedV1(s))).toEqual(s);
  const answered = play(s, true);
  const { id, answer } = current(s);
  const saved = {
    ...answered,
    game: { ...answered.game!, index: 0, choice: answer },
    history: { [id]: answered.history[id] },
  };
  const migrated = resume(restore(savedV1(saved)));
  expect(migrated).toEqual(answered);
  expect(submit(migrated, answer, id)).toBe(migrated);
});

test("ترحيل مراجعة السؤال الواحد وحفظ النتيجة المكتملة", () => {
  const skill = start(initial(), 20);
  const single = {
    ...skill,
    game: { ...skill.game!, ids: [current(skill).id] },
  };
  const upgraded = resume(restore(savedV1(single)));
  expect(current(upgraded)).toEqual(current(single));
  expect(new Set(upgraded.game!.ids).size).toBe(5);
  expect(resume(restore(savedV1(play(single, true)))).game!.won).toBe(true);
  let round = start(initial());
  for (let i = 0; i < 15; i++) round = play(round, true);
  expect(resume(restore(savedV1(round)))).toEqual(round);
});

test("لا يفقد تقدم الإصدار الأول أو أخطاءه إذا واصل بعد الخسارة", () => {
  const missed = play(play(start(initial()), true), false);
  const original = current(missed);
  const third = bank.find((q) => q.id === missed.game!.ids[2])!;
  const old = {
    ...missed,
    best: 54,
    history: {
      ...missed.history,
      [third.id]: { attempts: 1, correct: 1, firstSuccess: 1 },
    },
    game: {
      ...missed.game!,
      index: 2,
      done: false,
      answers: [...missed.game!.answers, third.answer],
      choice: third.answer,
      correct: 2,
      score: 8,
    },
  };
  const migrated = resume(restore(savedV1(old)));
  expect(migrated).toMatchObject({
    history: old.history,
    best: 4,
    previousBest: 54,
    errors: old.errors,
    game: {
      done: true,
      won: false,
      score: 4,
      index: 1,
      choice: missed.game!.choice,
    },
  });
  expect(current(migrated)).toEqual(original);
  expect(() =>
    restore(savedV1({ ...old, game: { ...old.game, score: 10 } })),
  ).toThrow();
});

test("ترقية مخزن الجهاز لا تكتب أثناء القراءة ولا تفقد التقدم عند الحفظ اللاحق", async () => {
  const old = play(start(initial()), false);
  const raw = savedV1({ ...old, game: { ...old.game!, done: false } });
  await AsyncStorage.setItem("solo-v1", raw);
  jest.mocked(AsyncStorage.setItem).mockClear();
  const migrated = await read();
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem("solo-v1")).toBe(raw);
  expect(migrated.errors).toEqual(old.errors);
  const round = startMistakes(migrated);
  await write(round);
  expect(await read()).toEqual(round);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
});

test("ترحيل حالة البناء الثالث واستئنافها وكسر الرقم دون فقد السؤال أو السجل", () => {
  const s = start(initial());
  const state = play(s, true);
  const old = JSON.stringify({
    ...state,
    schema: 2,
    best: 0,
    game: { ...state.game, recordAtStart: undefined },
  });
  const migrated = restore(old);
  expect(current(migrated)).toEqual(current(state));
  expect(migrated.history).toEqual(state.history);
  expect(migrated.game!.recordAtStart).toBe(4);
  const improved = resume(play(migrated, true));
  expect(improved.best).toBe(8);
  expect(start(improved, 18).best).toBe(8);
  expect(resume(play(improved, false)).best).toBe(8);
  expect(() =>
    restore(
      JSON.stringify({
        ...improved,
        game: { ...improved.game, recordAtStart: 99 },
      }),
    ),
  ).toThrow();
});
test("الجولة الجارية في الصيغة الأولى تثبت أفضل محطة من أول قراءة", () => {
  const playing = play(start(initial()), true);
  const { recordAtStart, mode, won, ...old } = playing.game!;
  const loaded = restore(
    JSON.stringify({ ...playing, best: 0, schema: 1, game: old }),
  );
  expect(loaded.best).toBe(4);
  expect(loaded.game!.recordAtStart).toBe(4);
  expect(resume(loaded)).toEqual({
    ...playing,
    game: { ...playing.game, recordAtStart: 4 },
  });
});

test("المحاولة السادسة بمساعدة لا تمنح الإتقان، والسؤال الجديد المستقل يمنحه", () => {
  let s = start(initial(), 19);
  for (let i = 0; i < 5; i++) s = play(s, true);
  s = start(s, 19);
  const assisted = current(s);
  s = resume(markHint(s, assisted.id));
  expect(markHint(s, assisted.id)).toBe(s);
  s = resume(play(s, true));
  expect(stats(s, 19)).toEqual({ attempts: 6, correct: 6, label: "جيّد" });
  expect(s.history[assisted.id].firstSuccess).toBe(0);
  expect(markHint(s, assisted.id)).toBe(s);
  expect(s.game!.assisted).toBe(false);
  s = resume(play(s, true));
  expect(stats(s, 19).label).toBe("متقن");
});

test.each(["main", "mistakes", "skill"])(
  "ترحيل رقم مشترك أكبر من نتيجة الجولة المحفوظة دون تغيير الإتقان %s",
  (mode) => {
    let s = play(play(start(initial()), true), false);
    s =
      mode === "main"
        ? start(s)
        : mode === "mistakes"
          ? startMistakes(s)
          : start(s, 18);
    s = play(s, true);
    const { mistakesBest, previousBest, ...old } = s;
    const { assisted, ...game } = s.game!;
    const migrated = resume(
      restore(
        JSON.stringify({
          ...old,
          schema: 2,
          best: 54,
          game: { ...game, recordAtStart: 54 },
        }),
      ),
    );
    expect(migrated.history).toEqual(s.history);
    expect(migrated.errors).toEqual(s.errors);
    expect(migrated.previousBest).toBe(54);
    expect(migrated.best).toBe(mode === "main" ? 4 : 0);
    expect(migrated.mistakesBest).toBe(mode === "mistakes" ? 4 : 0);
    expect(migrated.game!.recordAtStart).toBe(game.score);
    const next = resume(play(migrated, true));
    expect(next.previousBest).toBe(54);
    expect(start(next).game!.recordAtStart).toBe(mode === "main" ? 8 : 0);
    expect(startMistakes(next).game!.recordAtStart).toBe(
      mode === "mistakes" ? 8 : 0,
    );
  },
);
test("مصدر الرقم القديم مؤكد فقط بقدر النقاط المثبتة في الجولة", () => {
  const s = play(startMistakes(play(start(initial()), false)), true);
  const upgraded = resume(
    restore(JSON.stringify({ ...s, schema: 2, best: 4 })),
  );
  expect(upgraded).toMatchObject({ best: 0, mistakesBest: 4, previousBest: 0 });
  expect(start(upgraded).game!.recordAtStart).toBe(0);
  expect(startMistakes(upgraded).game!.recordAtStart).toBe(4);
});

test("انتهاء المئة عند الإقلاع يُبقي الإتقان والأرقام والأخطاء ولا يعيد احتسابها", async () => {
  const { readAtLaunch, withoutMain } =
    require("./storage") as typeof import("./storage");
  const failed = play(start(initial(), 18), false);
  const finished = play(play(startMistakes(failed), true), false);
  const playing = play(start({ ...finished, previousBest: 76 }), true);
  await write(playing);
  const statsBefore = stats(playing, 18);
  for (let i = 0; i < 2; i++) {
    const retired = await readAtLaunch();
    expect(retired).toEqual({ ...playing, game: null });
    expect(stats(retired, 18)).toEqual(statsBefore);
    expect(retired.best).toBe(4);
    expect(retired.mistakesBest).toBe(4);
    expect(retired.previousBest).toBe(76);
    expect(retired.errors).toEqual(finished.errors);
    expect(start(retired).game).toMatchObject({
      index: 0,
      correct: 0,
      score: 0,
      answers: [],
    });
  }
  for (const s of [
    finished,
    play(playing, false),
    startMistakes(finished),
    start(finished, 18),
  ]) {
    expect(withoutMain(s)).toBe(s);
    await write(s);
    expect(await readAtLaunch()).toEqual(s);
  }
});
