import { kiteFrame, kiteY } from "./kitePhysics";

test("the launch position and flag use the same height scale", () => {
  expect(kiteY(0)).toBe(163);
  expect(kiteY(14)).toBe(58);
});

const moves = [
  ["release", "up", 5],
  ["release", "down", -4],
  ["release", "down", -2],
  ["tighten", "up", 1],
  ["tighten", "down", 3],
] as const;

for (const [action, wind, delta] of moves) {
  test(`${action} ${wind} ${delta}: bounded motion, continuous attachments and reload`, () => {
    let largestStep = 0;
    for (let from = 0; from < 14; from++) {
      const to = Math.max(0, from + delta);
      const frame = (t: number) => kiteFrame(from, to, action, wind, t);
      expect(frame(0)).toEqual(kiteFrame(from, from, "release", "up", 1));
      expect(frame(1)).toEqual(kiteFrame(to, to, "tighten", "down", 0));
      expect(frame(2).kite.y).toBe(kiteY(to));
      let prev = frame(0);
      for (let i = 1; i <= 60; i++) {
        const { kite, line, angle } = frame(i / 60);
        if (!(
          kite.y >= 23 &&
          kite.y + 23 < 200 &&
          kite.x >= 120 &&
          kite.x < 240 &&
          Math.abs(angle) <= 14
        ))
          throw Error("kite outside stage");
        if (
          line[0].x !== 38 ||
          line[0].y !== 178 ||
          line[line.length - 1] !== kite
        )
          throw Error("detached");
        line.forEach(({ x, y }, j) => {
          if (!(y > 0 && y < 200 && (!j || x > line[j - 1].x)))
            throw Error("line outside stage or folded");
          largestStep = Math.max(
            largestStep,
            Math.hypot(x - prev.line[j].x, y - prev.line[j].y),
          );
        });
        prev = { kite, line, angle };
      }
    }
    expect(largestStep).toBeLessThan(3);
  });
}

test("downdraft precedes pitch correction, tension then recovery", () => {
  const at = (t: number) => kiteFrame(7, 10, "tighten", "down", t);
  expect(at(0.13).angle).toBeGreaterThan(0);
  expect(at(0.24).kite.y).toBeGreaterThan(kiteY(7));
  expect(at(0.42).angle).toBeLessThan(0);
  expect(at(0.75).kite.y).toBeLessThan(kiteY(7));
  const sag = ({ kite, line }: ReturnType<typeof kiteFrame>) =>
    line[4].y - (line[0].y + kite.y) / 2;
  expect(sag(at(0.48))).toBeLessThan(sag(at(0)));
  const released = kiteFrame(7, 3, "release", "down", 0.48);
  expect(sag(released)).toBeGreaterThan(sag(at(0)));
  expect(released.kite.x).toBeGreaterThan(at(0).kite.x);
});
