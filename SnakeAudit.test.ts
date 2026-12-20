import { bank } from "./engine";
import {
  answerSnake,
  cell,
  nextSnake,
  restoreSnake,
  snakeQuestion,
  startSnake,
} from "./snakeEngine";

// Independent fixtures, not derived from the engine's links or layout.
const lifts = new Map([
  [3, 15],
  [7, 19],
  [23, 35],
]);
const drops = new Map([
  [16, 4],
  [29, 17],
  [33, 21],
]);
const squares = Array.from({ length: 36 }, (_, i) => i + 1);

test("البدء أسفل اليمين والمرور بكل خانة مرة واحدة في صفوف متعرجة", () => {
  const rows = [
    [31, 32, 33, 34, 35, 36],
    [30, 29, 28, 27, 26, 25],
    [19, 20, 21, 22, 23, 24],
    [18, 17, 16, 15, 14, 13],
    [7, 8, 9, 10, 11, 12],
    [6, 5, 4, 3, 2, 1],
  ];
  rows.forEach((line, row) =>
    line.forEach((n, col) => expect(cell(n)).toEqual({ row, col })),
  );
});

test("تعداد كل موضع ووزن وخيار والتحقق من وجود طريق للفوز من كل موضع", () => {
  const initial = startSnake();
  expect(initial).toMatchObject({
    position: 1,
    phase: "question",
    turns: 0,
    correct: 0,
  });
  const predecessors = squares.map(() => new Set<number>());
  for (const weight of [1, 2, 3]) {
    const q = bank.find((question) => question.level === weight)!;
    for (const from of squares.slice(0, -1)) {
      const state = Object.freeze({
        ...initial,
        position: from,
        card: q.id,
        version: q.version,
        seen: [q.id],
      });
      expect(snakeQuestion(state).id).toBe(q.id);
      for (const choice of [0, 1, 2, 3]) {
        const right = choice === q.answer;
        const landed = right ? Math.min(from + weight, 36) : from;
        const to = right
          ? (lifts.get(landed) ?? drops.get(landed) ?? landed)
          : from;
        const kind = !right
          ? "stay"
          : to > landed
            ? "ladder"
            : to < landed
              ? "snake"
              : "step";
        const result = answerSnake(state, choice);
        expect(result).toMatchObject({
          choice,
          turns: 1,
          correct: Number(right),
          position: to,
          last: { from, landed, to, kind },
          phase: to === 36 ? "won" : "feedback",
        });
        expect(answerSnake(result, (choice + 1) % 4)).toEqual(result);
        if (to === 36) expect(nextSnake(result)).toEqual(result);
        if (right) predecessors[result.position - 1].add(from);
      }
    }
  }
  const winning = new Set([36]);
  for (const n of winning)
    for (const prev of predecessors[n - 1]) winning.add(prev);
  expect([...winning].sort((a, b) => a - b)).toEqual(squares);
});

test("استعادة السؤال والتصحيح دون إعادة احتساب الحركة أو قبول تغيير الخانة", () => {
  const initial = startSnake();
  const q = snakeQuestion(initial);
  for (const choice of [q.answer, (q.answer + 1) % 4]) {
    const feedback = answerSnake(initial, choice);
    const next = nextSnake(feedback);
    expect(next.position).toBe(feedback.position);
    expect(next.card).not.toBe(initial.card);
    for (const s of [initial, feedback, next])
      expect(restoreSnake(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(
      restoreSnake({ ...feedback, position: feedback.position + 1 }),
    ).toBeNull();
    expect(restoreSnake({ ...feedback, version: -1 })).toBeNull();
  }
});
