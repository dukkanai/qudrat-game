import { Clock } from "./clock";
import { initialDrive, step } from "./physics";
import { finish } from "./ground";
import type { Drive } from "./types";
const full = { gas: 1, brake: 0 };
const idle = { gas: 0, brake: 0 };

test("تطابق كل نبضة مع إعادة نفس المدخلات", () => {
  function run(rate: number) {
    const c = new Clock(initialDrive("soft"));
    const path: Drive[] = [];
    for (let i = 0; i <= rate * 4; i++) {
      const input =
        i <= rate
          ? full
          : i <= rate * 3
            ? { gas: 0.7, brake: 0 }
            : { gas: 0, brake: 1 };
      c.frame(25000 + (i * 1000) / rate, input, (s) => path.push(s));
    }
    expect(path).toHaveLength(240);
    return path;
  }
  const expected = run(60);
  expect(run(30)).toEqual(expected);
  expect(run(120)).toEqual(expected);
});

test("الاستيفاء للعرض وحده ويحفظ دوران العجلات عبر دورة كاملة", () => {
  const a = initialDrive("firm");
  a.vx = 10;
  a.front.omega = 25;
  a.front.angle = 2 * Math.PI - 0.1;
  const b = step(a, full);
  const c = new Clock(a);
  const tick = jest.fn();
  c.frame(0, full, tick);
  const draw = c.frame(25, full, tick)!;
  expect(tick).toHaveBeenCalledTimes(1);
  expect(c.state).toEqual(b);
  expect(draw.front.angle).toBeCloseTo((a.front.angle + b.front.angle) / 2);
  expect(draw.x).toBeCloseTo((a.x + b.x) / 2);
  expect(draw.pitch).toBeCloseTo((a.pitch + b.pitch) / 2);
  expect(draw.rear.compression).toBeCloseTo(
    (a.rear.compression + b.rear.compression) / 2,
  );
});

test.each([100, 249, 250, 251, -1, Infinity, NaN])(
  "تجميد الفاصل %s بلا لحاق",
  (ms) => {
    const c = new Clock(initialDrive("soft"));
    const tick = jest.fn();
    c.frame(0, full, tick);
    expect(c.frame(ms, full, tick)).toBeNull();
    expect(c.frame(50, full, tick)).toBeNull();
    expect(tick).not.toHaveBeenCalled();
  },
);

test("رفض دفعة تتجاوز خمس نبضات حتى إذا كان الفاصل أقل من مئة", () => {
  const c = new Clock(initialDrive("firm"));
  const tick = jest.fn();
  c.frame(0, full, tick);
  expect(c.frame(90, full, tick)).not.toBeNull();
  expect(c.frame(185, full, tick)).toBeNull();
  expect(tick).toHaveBeenCalledTimes(5);
  const resumed = new Clock(c.state);
  resumed.frame(5000, idle, tick);
  resumed.frame(5066, idle, tick);
  expect(resumed.state.tick).toBe(8);
});

test.each([
  [finish - 0.01, 5],
  [-4.99, -5],
])("توقّف عند تجاوز الحد من %s", (x, vx) => {
  const c = new Clock({ ...initialDrive("firm"), x, vx });
  const tick = jest.fn();
  c.frame(0, idle, tick);
  expect(c.frame(80, idle, tick)).toBe(c.state);
  c.frame(160, idle, tick);
  expect(tick).toHaveBeenCalledTimes(1);
});
