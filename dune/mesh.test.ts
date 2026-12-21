import { meshes, matrices } from "./mesh";
import { initialDrive } from "./physics";
import { height, slope, finish } from "./ground";

const objects = meshes("firm");

test.each(["soft", "firm"] as const)(
  "complete finite triangles within low-tier budget on %s",
  (sand) => {
    const parts = meshes(sand);
    expect(parts.length).toBe(matrices(initialDrive(sand), 0.6).length);
    expect(parts.reduce((n, a) => n + a.length / 18, 0)).toBeLessThan(60000);
    expect(
      parts.slice(1, 7).reduce((n, a) => n + a.length / 18, 0),
    ).toBeLessThan(14000);
    for (const a of parts) {
      expect(a.length % 18).toBe(0);
      expect(a.length).toBeGreaterThan(0);
      expect(
        a.every(
          (v, i) => Number.isFinite(v) && (i % 6 < 3 || (v >= 0 && v <= 1)),
        ),
      ).toBe(true);
    }
  },
);

test("front suspension and spin change only the two front transforms", () => {
  const initial = initialDrive("firm");
  const ref = matrices(initial, 0.6);
  for (const patch of [{ angle: 0.5 }, { compression: 0.31 }]) {
    const next = matrices(
      { ...initial, front: { ...initial.front, ...patch } },
      0.6,
    );
    expect(
      next.flatMap((a, i) => (a.some((n, k) => n !== ref[i][k]) ? [i] : [])),
    ).toEqual([2, 3]);
  }
});

test.each([0.44, 0.52, 0.62, 0.75, 1, 1.6])(
  "camera keeps the truck in frame across the ridge at aspect %f",
  (aspect) => {
    let left = 1,
      right = 0,
      top = 1,
      bottom = 0;
    for (let x = 0; x <= finish; x += 2) {
      const state = {
        ...initialDrive("firm"),
        x,
        y: height(x) + 0.75,
        pitch: Math.atan(slope(x)),
      };
      const transforms = matrices(state, aspect);
      for (let i = 1; i <= 5; i++) {
        const m = transforms[i],
          a = objects[i];
        for (let k = 0; k < a.length; k += 6) {
          const w = m[3] * a[k] + m[7] * a[k + 1] + m[11] * a[k + 2] + m[15];
          const u =
            0.5 +
            (0.5 * (m[0] * a[k] + m[4] * a[k + 1] + m[8] * a[k + 2] + m[12])) /
              w;
          const v =
            0.5 -
            (0.5 * (m[1] * a[k] + m[5] * a[k + 1] + m[9] * a[k + 2] + m[13])) /
              w;
          if (w <= 0) throw Error("behind camera");
          left = Math.min(left, u);
          right = Math.max(right, u);
          top = Math.min(top, v);
          bottom = Math.max(bottom, v);
        }
      }
    }
    expect(left).toBeGreaterThan(0.04);
    expect(right).toBeLessThan(0.96);
    expect(top).toBeGreaterThan(0.32);
    expect(bottom).toBeLessThan(0.94);
  },
);
