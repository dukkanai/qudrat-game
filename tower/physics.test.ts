import { analyze, type Block } from "./physics";

const light = (...positions: number[]): Block[] =>
  positions.map((x) => ({ x, mass: 1 }));

test("light steps first warn, then topple an upper stack over a stable foot", () => {
  const blocks = light(0, 30, 60, 90);
  const steps = blocks.map((_, i) => analyze(blocks.slice(0, i + 1)));
  expect(steps.map((step) => step.status)).toEqual([
    "stable",
    "stable",
    "warning",
    "falling",
  ]);
  expect(steps[2]).toMatchObject({
    joint: 1,
    left: -20,
    right: 50,
    centerX: 45,
    margin: 5,
    direction: 1,
    pivotX: 50,
  });
  // The whole stack projects to 45, inside the foot. The upper three
  // project to 60, outside their shared contact with the first block.
  expect(steps[3]).toMatchObject({
    joint: 1,
    centerX: 60,
    margin: -10,
    direction: 1,
    pivotX: 50,
  });
});

test("the base can tip the whole stack while both upper contacts hold", () => {
  expect(analyze(light(-40, -70, -100))).toEqual({
    status: "falling",
    joint: 0,
    left: -60,
    right: 10,
    centerX: -70,
    margin: -10,
    direction: -1,
    pivotX: -60,
  });
});

test("empty and centred towers stay level through all fifteen placements", () => {
  const blocks: Block[] = [];
  expect(analyze(blocks)).toMatchObject({ status: "stable", direction: 0 });
  for (let i = 0; i < 15; i++) {
    blocks.push({ x: 0, mass: (i % 3) + 1 });
    expect(analyze(blocks)).toMatchObject({
      status: "stable",
      centerX: 0,
      direction: 0,
      margin: 50,
    });
  }
});

test("a counterweight helps on the inside and hurts on the outside", () => {
  const leaning = light(0, 40, 50);
  const small = analyze([...leaning, { x: 20, mass: 1 }]);
  const large = analyze([...leaning, { x: 20, mass: 3 }]);
  expect(small).toMatchObject({ status: "warning", joint: 1, margin: 40 / 3 });
  expect(large).toMatchObject({ status: "stable", margin: 20 });

  const outer = (mass: number) => analyze([...light(0, 30), { x: 60, mass }]);
  expect(outer(1)).toMatchObject({ status: "warning", centerX: 45 });
  expect(outer(2)).toMatchObject({ status: "falling", margin: 0 });
  expect(outer(3)).toMatchObject({ status: "falling", centerX: 52.5 });
});

test("warning includes the threshold and a centre exactly at the edge falls", () => {
  expect(analyze(light(44)).status).toBe("stable");
  expect(analyze(light(45)).status).toBe("warning");
  expect(analyze(light(60))).toMatchObject({ status: "falling", pivotX: 60 });
  expect(analyze(light(0, -35))).toMatchObject({
    status: "warning",
    margin: 15,
  });
  expect(analyze(light(0, -50))).toMatchObject({
    status: "falling",
    joint: 1,
    direction: -1,
    pivotX: -50,
    margin: 0,
  });
  const near = (x: number) => analyze([...light(0, 30), { x, mass: 2 }]);
  expect(near(59)).toMatchObject({ status: "warning", margin: 2 / 3 });
  expect(near(61)).toMatchObject({ status: "falling", margin: -2 / 3 });
});

test("a detached top cannot pull a lower joint over with it", () => {
  expect(analyze([...light(50), { x: 160, mass: 3 }])).toMatchObject({
    status: "falling",
    joint: 1,
    direction: 1,
  });
});

test("ties choose the higher joint and mirrored replays reverse only the axis", () => {
  const blocks = Object.freeze(light(0, 25, 75).map((b) => Object.freeze(b)));
  const result = analyze(blocks);
  expect(result).toMatchObject({ status: "falling", joint: 2, margin: 0 });
  expect(analyze(light(0, -25, -75))).toEqual({
    ...result,
    centerX: -result.centerX,
    pivotX: -result.pivotX,
    direction: -result.direction,
    left: -result.right,
    right: -result.left,
  });
  for (let i = 0; i < 100; i++) expect(analyze(blocks)).toEqual(result);
});

test("invalid inputs cannot be scored as stable", () => {
  for (const mass of [NaN, Infinity, -1, 0, 1.5])
    expect(() => analyze([{ x: 0, mass }])).toThrow(RangeError);
  for (const x of [NaN, Infinity, -Infinity, 0.5])
    expect(() => analyze([{ x, mass: 1 }])).toThrow(RangeError);
  expect(() => analyze(light(Infinity, 0))).toThrow(RangeError);
});
