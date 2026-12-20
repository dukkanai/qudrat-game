import { links, moveSnake } from "./snakeEngine";
import { duration, linkPoint, point, sample } from "./snakePath";

test("تمر القطعة بمراكز الخانات من دون اختصار المنعطفات", () => {
  expect(point(1)).toEqual({ x: 5.5, y: 5.5 });
  expect(point(36)).toEqual({ x: 5.5, y: 0.5 });
  for (const corner of [6, 12, 18, 24, 30]) {
    const move = moveSnake(corner - 1, 3, true);
    for (let i = 0; i < 3; i++) {
      const a = point(move.from + i);
      const b = point(move.from + i + 1);
      expect(sample(move, i * 300)).toEqual(a);
      expect(sample(move, i * 300 + 150)).toEqual({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
    }
  }
});

test.each(links)("تتبّع الرابط من $from إلى $to", ({ from, to }) => {
  const move = moveSnake(from - 1, 1, true);
  expect(sample(move, 300)).toEqual(point(from));
  expect(sample(move, 420)).toEqual(point(from));
  expect(linkPoint(from, to, 0)).toEqual(point(from));
  expect(linkPoint(from, to, 1)).toEqual(point(to));
  let maxOffset = 0;
  for (let ms = 420; ms <= duration(move); ms += 8) {
    const p = sample(move, ms);
    const t = (p.y - point(from).y) / (point(to).y - point(from).y);
    expect(p.x).toBeCloseTo(linkPoint(from, to, t).x, 10);
    maxOffset = Math.max(maxOffset, Math.abs(p.x - point(from).x));
  }
  expect(maxOffset).toBeLessThanOrEqual(0.16);
  if (to < from) expect(maxOffset).toBeGreaterThan(0.14);
  else expect(maxOffset).toBe(0);
  expect(sample(move, duration(move))).toEqual(point(to));
});

test("تدرّج السرعة وثبات القطعة عند الخطأ والنهاية", () => {
  const move = moveSnake(35, 3, true);
  expect(duration(move)).toBe(300);
  expect(sample(move, -1)).toEqual(point(35));
  expect(sample(move, 75).x).toBeLessThan(point(35).x + 0.25);
  expect(sample(move, 225).x).toBeGreaterThan(point(36).x - 0.25);
  expect(sample(move, 999)).toEqual(point(36));
  const stay = moveSnake(2, 1, false);
  expect(duration(stay)).toBe(0);
  expect(sample(stay, 999)).toEqual(point(2));
});
