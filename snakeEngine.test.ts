import { bank } from "./engine";
import {
  answerSnake,
  cell,
  finish,
  links,
  moveSnake,
  nextSnake,
  restoreSnake,
  snakeQuestion,
  startSnake,
} from "./snakeEngine";

test("مسار متصل من أسفل اليمين إلى أعلى اليمين", () => {
  const cells = Array.from({ length: finish }, (_, i) => cell(i + 1));
  expect(cells[0]).toEqual({ row: 5, col: 5 });
  expect(cells[35]).toEqual({ row: 0, col: 5 });
  expect(new Set(cells.map((c) => c.row * 6 + c.col)).size).toBe(36);
  cells
    .slice(1)
    .forEach(({ row, col }, i) =>
      expect(Math.abs(row - cells[i].row) + Math.abs(col - cells[i].col)).toBe(
        1,
      ),
    );
});

test.each(links)("نقل واحد عند الوصول من $from إلى $to", ({ from, to }) => {
  expect(moveSnake(from - 1, 1, true)).toEqual({
    from: from - 1,
    landed: from,
    to,
    kind: to > from ? "ladder" : "snake",
  });
  expect(moveSnake(from, 3, false).to).toBe(from);
  expect(moveSnake(to - 1, 1, true).kind).toBe("step");
});

test("سحب دورة كاملة واستئناف الخطأ مع منع التسليم المكرر", () => {
  const ids = new Set<string>();
  let s = startSnake();
  for (let i = 0; i < bank.length; i++) {
    ids.add(s.card);
    const q = snakeQuestion(s);
    const feedback = answerSnake(s, (q.answer + 1) % 4);
    expect(answerSnake(feedback, q.answer)).toBe(feedback);
    expect(feedback.position).toBe(1);
    s = nextSnake(feedback);
  }
  expect(ids.size).toBe(bank.length);
  expect(s.seen).toEqual([s.card]);
  expect(restoreSnake(JSON.parse(JSON.stringify(s)))).toEqual(s);
});

test("استبعاد الأسئلة النشطة وبقاء آخر سؤال مؤهل", () => {
  const skip = bank.slice(1).map((q) => q.id);
  const s = startSnake(skip);
  expect(s.card).toBe(bank[0].id);
  expect(nextSnake(answerSnake(s, 0), skip).card).toBe(s.card);
  expect(() => startSnake(bank.map((q) => q.id))).toThrow("لا يوجد سؤال متاح");
});

test("استعادة الفوز وتثبيت الحركة بالوزن حتى عند تجاوز النهاية", () => {
  const skip = bank.filter((q) => q.level !== 2).map((q) => q.id);
  let s = startSnake(skip);
  for (const position of [15, 17, 19, 21, 35, 36]) {
    s = answerSnake(s, snakeQuestion(s).answer);
    expect(s.position).toBe(position);
    expect(restoreSnake(JSON.parse(JSON.stringify(s)))).toEqual(s);
    if (position < finish) s = nextSnake(s, skip);
  }
  expect(s.phase).toBe("won");
  expect(nextSnake(s)).toBe(s);
  expect(answerSnake(s, 1)).toBe(s);
  expect(moveSnake(35, 1, true).to).toBe(finish);
});

test("رفض استعادة حركة أو اختيار أو إصدار غير مطابق", () => {
  const s = startSnake();
  expect(answerSnake(s, -1)).toBe(s);
  const f = answerSnake(s, snakeQuestion(s).answer);
  for (const invalid of [
    { ...s, version: s.version + 1 },
    { ...s, position: 30 },
    { ...f, choice: 4 },
    { ...f, last: { ...f.last, to: 36 } },
    { ...f, phase: "won" },
    { ...f, correct: 0 },
    { ...f, seen: [] },
  ]) {
    expect(restoreSnake(invalid)).toBeNull();
  }
});
test("تتحقق الاستعادة من الوزن الفعلي للسؤال السابق وإن كانت الخانة ممكنة بوزن آخر", () => {
  const easy = startSnake(bank.filter((q) => q.level !== 1).map((q) => q.id));
  const next = nextSnake(answerSnake(easy, snakeQuestion(easy).answer));
  expect(next.position).toBe(2);
  expect(restoreSnake({ ...next, position: 15 })).toBeNull();
  expect(restoreSnake({ ...next, answers: [] })).toBeNull();
});
