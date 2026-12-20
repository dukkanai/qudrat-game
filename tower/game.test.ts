import { initial, start } from "../engine";
import {
  candidate,
  hasLanding,
  height,
  limits,
  REACH,
  restoreTower,
  startTower,
  STEP,
  type Tower,
  towerQuestion,
  towerStep,
  TURNS,
} from "./game";
import { analyze, type Block } from "./physics";

test("معايرة القطع الخفيفة قبل ربط الأسئلة", () => {
  const blocks: Block[] = [];
  const states = [0, 30, 60, 90].map((x) => {
    blocks.push({ x, mass: 1 });
    return analyze(blocks).status;
  });
  expect(states).toEqual(["stable", "stable", "warning", "falling"]);
  expect(analyze(blocks)).toMatchObject({ joint: 1, direction: 1 });
});

function answer(t: Tower, correct = true) {
  const q = towerQuestion(t)!;
  return towerStep(t, { choice: correct ? q.answer : (q.answer + 1) % 4 });
}

function place(t: Tower, x: number) {
  const moved = towerStep(answer(t), { x });
  expect(candidate(moved).x).toBe(x);
  return towerStep(moved, "place");
}

function resume(t: Tower) {
  const restored = restoreTower(JSON.parse(JSON.stringify(t)));
  expect(restored).toEqual(t);
  return restored;
}

test("الخطأ يفوّت قطعة فقط ويُبقي السؤال وشرح الخيار حتى المتابعة", () => {
  const t = place(startTower(), 20);
  const q = towerQuestion(t)!;
  const missed = resume(answer(t, false));
  expect(missed.phase).toBe("feedback");
  expect(towerQuestion(missed)).toBe(q);
  expect(q.explanations[missed.choice!]).toBeTruthy();
  for (const action of [
    { choice: q.answer },
    { x: 0 },
    "place",
    "replay",
  ] as const)
    expect(towerStep(missed, action)).toBe(missed);
  const next = resume(towerStep(missed, "continue"));
  expect(next.card).not.toBe(t.card);
  expect(next).toMatchObject({
    turn: t.turn + 1,
    best: t.best,
    blocks: t.blocks,
    x: t.x,
    choice: null,
  });
  expect(towerStep(next, "continue")).toBe(next);
});

test("صحة الإجابة تفتح مجال التحريك مرة واحدة، والارتفاع لا يتغيّر حتى التثبيت", () => {
  const t = startTower();
  expect(candidate(t)).toEqual({ x: 0, mass: 1 });
  for (const choice of [-1, 4, 0.5, NaN])
    expect(towerStep(t, { choice })).toBe(t);
  expect(towerStep(t, { x: STEP })).toBe(t);
  expect(towerStep(t, "place")).toBe(t);
  const open = resume(answer(t));
  expect(open.phase).toBe("placing");
  expect(answer(open, false)).toBe(open);
  expect(towerStep(open, "continue")).toBe(open);
  expect(limits(open)).toEqual({ min: -REACH, max: REACH });
  for (const x of [-REACH - STEP, REACH + STEP, STEP / 2, NaN, Infinity])
    expect(towerStep(open, { x })).toBe(open);
  const moved = resume(towerStep(open, { x: -STEP }));
  expect(moved).toMatchObject({ best: 0, blocks: [], x: -STEP });
  const placed = resume(towerStep(moved, "place"));
  expect(placed.blocks).toEqual([{ x: -STEP, mass: 1 }]);
  expect(limits(placed)).toEqual({ min: -STEP - REACH, max: -STEP + REACH });
  expect(placed.best).toBe(1);
  expect(height(placed)).toBe(1);
  expect(towerStep(placed, "place")).toBe(placed);
});

test("ثلاث صعوبات متدرجة وجولتان دون تكرار أو تعديل الجولة النشطة", () => {
  const solo = start(initial());
  const before = JSON.stringify(solo);
  const cards = new Set<string>();
  const random = jest.spyOn(Math, "random").mockReturnValue(0);
  try {
    let t = startTower(solo);
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < TURNS; i++) {
        expect(t.turn).toBe(i);
        const q = towerQuestion(t)!;
        const mass = 1 + Math.floor(i / 5);
        expect(q.level).toBe(mass);
        expect(candidate(t).mass).toBe(mass);
        expect(solo.game!.ids).not.toContain(q.id);
        cards.add(q.id);
        const moved = towerStep(answer(t), { x: 0 });
        t = towerStep(moved, "place", solo);
        expect(height(t)).toBe(i + 1);
        expect(t.blocks[i]).toEqual({ x: 0, mass });
      }
      expect(t.phase).toBe("complete");
      expect(towerQuestion(t)).toBeNull();
      expect(t.best).toBe(15);
      t = resume(towerStep(resume(t), "replay", solo));
      expect(t).toMatchObject({
        blocks: [],
        best: 15,
        turn: 0,
        phase: "question",
      });
    }
    expect(cards.size).toBe(30);
    expect(JSON.stringify(solo)).toBe(before);
  } finally {
    random.mockRestore();
  }
});

test("وزن القطعة الصعبة قد يعيد الاتزان عند وضعها على الجانب المقابل", () => {
  let t = startTower();
  for (let i = 0; i < 8; i++) t = place(t, 0);
  t = place(place(t, 40), 50);
  expect(analyze(t.blocks)).toMatchObject({ status: "warning", margin: 5 });
  expect(analyze([...t.blocks, { x: 20, mass: 2 }]).status).toBe("warning");
  const fixed = resume(place(t, 20));
  expect(fixed.blocks.at(-1)).toEqual({ x: 20, mass: 3 });
  expect(analyze(fixed.blocks).status).toBe("stable");
});

test.each([-1, 1])(
  "لا يبقى موضع للقطعة الثقيلة عند تعارض الوصلات في الاتجاه %i",
  (sign) => {
    let t = startTower();
    for (const x of [10, 50, 40, 30, 0, 30, 20, 0, -30, -50])
      t = place(t, x === 0 ? 0 : sign * x);
    expect(t.phase).toBe("question");
    expect(candidate(t).mass).toBe(3);
    expect(hasLanding(t.blocks, 3)).toBe(false);
    const { min, max } = limits(t);
    for (let x = min; x <= max; x += STEP)
      expect(place(t, x).phase).toBe("collapsed");
  },
);

test.each([-1, 1])(
  "موضع وحيد مع تحذير للمتوسطة يختفي بعد تفويت الدور وبدء الصعب في الاتجاه %i",
  (sign) => {
    let t = startTower();
    expect(hasLanding(t.blocks, 1)).toBe(true);
    for (const x of [50, 40, 30, 30, 30, 0, 10, -10, -50])
      t = place(t, x === 0 ? 0 : sign * x);
    expect(candidate(t).mass).toBe(2);
    expect(hasLanding(t.blocks, 2)).toBe(true);
    const { min, max } = limits(t);
    const safe = [];
    for (let x = min; x <= max; x += STEP)
      if (place(t, x).phase !== "collapsed") safe.push(x);
    expect(safe).toEqual([-10 * sign]);
    expect(analyze(place(t, safe[0]).blocks).status).toBe("warning");

    const next = resume(towerStep(answer(t, false), "continue"));
    expect(next.blocks).toEqual(t.blocks);
    expect(candidate(next).mass).toBe(3);
    expect(hasLanding(next.blocks, candidate(next).mass)).toBe(false);
  },
);

test("تكرار التثبيت دون تصحيح الموضع يهدم البرج ولا يمنح ارتفاع القطعة الساقطة", () => {
  let t = startTower();
  while (t.phase === "question") {
    const open = answer(t);
    const preview = analyze([...t.blocks, candidate(open)]);
    t = towerStep(open, "place");
    expect(t.phase === "collapsed").toBe(preview.status === "falling");
  }
  expect(t.phase).toBe("collapsed");
  expect(t.blocks.map((b) => b.x)).toEqual([0, 20, 50, 70, 100]);
  expect(height(t)).toBe(4);
  expect(t.best).toBe(4);
  expect(towerQuestion(t)).toBeNull();
  expect(towerStep(t, "place")).toBe(t);
  const again = towerStep(resume(t), "replay");
  expect(again.recent).toContain(t.card);
  expect(again.recent).not.toContain(again.card);
  const fallen = resume(place(again, -REACH));
  expect(fallen.phase).toBe("collapsed");
  expect(height(fallen)).toBe(0);
  expect(fallen.best).toBe(4);
});

test("تنتهي فرص الأسئلة بعد شرح الخطأ الأخير في جولة بلا ارتفاع", () => {
  let t = startTower();
  for (let i = 0; i < TURNS; i++) {
    const missed = answer(t, false);
    expect(missed.phase).toBe("feedback");
    t = towerStep(missed, "continue");
  }
  expect(resume(t)).toMatchObject({ phase: "complete", best: 0, blocks: [] });
  expect(height(t)).toBe(0);
});

test("رفض حفظ يخالف ترتيب الأسئلة أو الإصدارات أو الفيزياء أو أفضل ارتفاع", () => {
  const t = place(startTower(), 0);
  const first = t.past[0];
  for (const invalid of [
    null,
    { ...t, schema: 2 },
    { ...t, card: first.card },
    { ...t, version: t.version + 1 },
    { ...t, past: [{ ...first, version: first.version + 1 }] },
    { ...t, past: [{ ...first, choice: (first.choice! + 1) % 4 }] },
    { ...t, recent: [t.card] },
    { ...t, turn: 2 },
    { ...t, phase: "complete" },
    { ...t, best: 0 },
    { ...t, best: TURNS + 1 },
    { ...t, blocks: [{ x: 0, mass: 2 }] },
    { ...t, blocks: [{ x: REACH, mass: 1 }] },
    { ...answer(t), x: 5 },
    { ...answer(t), x: "10" },
    { ...answer(t), x: REACH + STEP },
  ])
    expect(() => restoreTower(invalid)).toThrow("تعذّر التحقق");
});
