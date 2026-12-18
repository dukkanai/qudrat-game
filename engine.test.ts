import {
  current,
  initial,
  next,
  points,
  restore,
  start,
  stats,
  submit,
  State,
} from "./engine";

function play(state: State, hit: boolean) {
  const q = current(state);
  return submit(state, hit ? q.answer : (q.answer + 1) % 4);
}

function resume(state: State) {
  const restored = restore(JSON.stringify(state));
  expect(restored).toEqual(state);
  return restored;
}

test.each([true, false])(
  "توزيع النقاط وثبات المحاولة والاستئناف مع صحة %s",
  (hit) => {
    let s = start(resume(initial()));
    expect(new Set(s.game!.ids).size).toBe(15);
    for (let i = 0; i < 15; i++) {
      const value = [4, 6, 10][Math.floor(i / 5)];
      expect(points(current(s))).toBe(value);
      expect(next(s)).toBe(s);
      const before = s.game!.score;
      s = resume(play(s, hit));
      expect(play(s, !hit)).toBe(s);
      expect(s.game!.score).toBe(before + (hit ? value : 0));
      s = resume(next(s));
    }
    expect(s.game!.done).toBe(true);
    expect(next(s)).toBe(s);
    expect(s.best).toBe(hit ? 100 : 0);
    expect(s.errors.length).toBe(hit ? 0 : 15);
  },
);

test("يحفظ الاختيار الخاطئ ولا يخسر نقاطاً ولا يكرر سؤال المراجعة نفسه", () => {
  const s = next(play(start(initial()), true));
  const q = current(s);
  const mistake = play(s, false);
  expect(mistake.game!.score).toBe(4);
  expect(mistake.errors).toEqual([{ id: q.id, choice: mistake.game!.choice }]);
  const review = start(mistake, q.lesson, q.id);
  expect(current(review).lesson).toBe(q.lesson);
  expect(current(review).id).not.toBe(q.id);
  const end = resume(next(play(review, true)));
  expect(end.game!.done).toBe(true);
  expect(end.best).toBe(0);
  expect(end.errors).toEqual(mistake.errors);
});

test("التدريب يبدأ بالسهل والإتقان يستلزم أسئلة جديدة في جلستين", () => {
  let s = start(initial(), 18);
  expect(current(s).level).toBe(1);
  const ids = s.game!.ids;
  for (let i = 0; i < 5; i++) s = next(play(s, true));
  expect(stats(s, 18)).toEqual({ attempts: 5, correct: 5, label: "جيّد" });
  s = start(resume(s), 18);
  expect(s.game!.ids.every((id) => !ids.includes(id))).toBe(true);
  s = resume(play(s, true));
  expect(stats(s, 18).label).toBe("متقن");
  expect(stats(s, 19).attempts).toBe(0);
  expect(s.game!.score).toBe(0);
  expect(s.best).toBe(0);
});

test("الإعادة بعد أخطاء لا تحوّل الحفظ إلى إتقان", () => {
  let s = initial();
  for (const hit of [false, false, true, true]) {
    s = start(s, 20);
    while (!s.game!.done) s = next(play(s, hit));
  }
  expect(stats(resume(s), 20)).toEqual({
    attempts: 20,
    correct: 10,
    label: "قيد التدريب",
  });
});

test("رفض المدخلات والحفظ التالف والإصدار غير المطابق", () => {
  const s = start(initial());
  for (const bad of [NaN, -1, 0.1, 4]) expect(submit(s, bad)).toBe(s);
  expect(() => start(s, 77)).toThrow();
  for (const patch of [
    { versions: "old" },
    { schema: 2 },
    { errors: [{}] },
    { game: { ...s.game, score: 4 } },
    { game: { ...s.game, ids: [] } },
    { game: { ...s.game, choice: 0 } },
    { game: { ...s.game, done: true } },
  ])
    expect(() => restore(JSON.stringify({ ...s, ...patch }))).toThrow();
});

test("تظل أفضل جولة مستقلة عن إجابات التدريب والجولات اللاحقة", () => {
  let s = start(initial());
  for (let i = 0; i < 15; i++) {
    s = next(play(s, i % 2 === 0));
  }
  expect(s.best).toBe(54);
  s = start(s, 19);
  for (let i = 0; i < 5; i++) s = next(play(s, true));
  expect(s.best).toBe(54);
  s = start(s);
  for (let i = 0; i < 15; i++) s = next(play(s, false));
  expect(resume(s).best).toBe(54);
});
