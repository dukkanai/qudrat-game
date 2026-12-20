import {
  bank,
  current,
  initial,
  markHint,
  restore,
  start,
  submit,
} from "./engine";
import { type Expr } from "./Formula";
import legacy from "./legacySkills.json";
import lessons from "./lessons.json";

function evaluate(e: Expr): number {
  if (typeof e === "number") return e;
  if (!Array.isArray(e)) throw Error("variable");
  const x = evaluate(e[1]);
  switch (e[0]) {
    case "abs":
      return Math.abs(x);
    case "negative":
      return -x;
    case "root":
      return Math.sqrt(x);
    case "cubeRoot":
      return Math.cbrt(x);
    case "power":
      return x ** evaluate(e[2]);
    case "×":
      return x * evaluate(e[2]);
    case "÷":
      return x / evaluate(e[2]);
    case "+":
      return x + evaluate(e[2]);
    case "−":
      return x - evaluate(e[2]);
    default:
      throw Error(e[0]);
  }
}
test.each(bank.slice(30, 600).map((q) => [q.id, q] as const))(
  "حساب الصيغة المعروضة %s",
  (_, q) => {
    const choices = q.choices.map((c) =>
      Number(
        c
          .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 1632))
          .replace("٫", ".")
          .replace("٪", ""),
      ),
    );
    expect(choices.every(Number.isFinite)).toBe(true);
    expect(new Set(choices).size).toBe(4);
    expect(evaluate(q.calculation!)).toBeCloseTo(choices[q.answer], 7);
  },
);
test("ترحيل قائمة النسخة الرابعة مع مساعدة معلقة ورفض خلط الهويات", () => {
  const old = bank.slice(0, 30);
  expect(Object.keys(legacy)).toEqual(old.map((q) => q.id));
  const s = start(initial(), 18, "18-01");
  s.game!.ids = old.slice(0, 5).map((q) => q.id);
  const assisted = markHint(s, "18-01");
  const versions = JSON.stringify(old.map((q) => [q.id, q.version]));
  const raw = JSON.stringify({ ...assisted, versions });
  const restored = restore(raw);
  expect(restored).toEqual(assisted);
  const next = submit(restored, current(restored).answer, "18-01");
  expect(next.history["18-01"]).toMatchObject({ correct: 1, firstSuccess: 0 });
  expect(restore(JSON.stringify(next))).toEqual(next);
  expect(() => restore(raw.replace("18-05", "01-01"))).toThrow();
  expect(() =>
    restore(JSON.stringify({ ...start(initial(), 1), versions })),
  ).toThrow();
});
test.each(Object.keys(lessons).map(Number))(
  "تغطية الدرس %i والتدريب الموجه",
  (l) => {
    const pool = bank.filter((q) => q.lesson === l);
    expect(
      new Set(pool.map((q) => q.skill ?? legacy[q.id as keyof typeof legacy]))
        .size,
    ).toBe(pool.length);
    expect(
      [1, 2, 3].map((n) => pool.filter((q) => q.level === n).length >= 4),
    ).toEqual([true, true, true]);
    for (const q of pool) {
      expect(q.skill ?? legacy[q.id as keyof typeof legacy]).toBeTruthy();
      const s = start(initial(), l, q.id);
      expect(current(s)).toEqual(q);
      expect(new Set(s.game!.ids).size).toBe(5);
      expect(restore(JSON.stringify(s))).toEqual(s);
    }
    let s = initial();
    const seen = new Set<string>();
    for (let i = 0; i < Math.ceil(pool.length / 5); i++) {
      s = start(s, l);
      for (let j = 0; j < 5; j++) {
        const q = current(s);
        expect(q.lesson).toBe(l);
        if (i < 2) expect(seen.has(q.id)).toBe(false);
        seen.add(q.id);
        s = submit(s, q.answer, q.id);
      }
      expect(s.game!.won).toBe(true);
    }
    expect(seen.size).toBe(pool.length);
  },
);
