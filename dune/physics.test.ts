import { height, slope, crest, finish } from "./ground";
import { initialDrive, step } from "./physics";
import type { Drive } from "./types";

function run(start: Drive, ticks: number, gas = 0, brake = 0) {
  let s = start;
  for (let i = 0; i < ticks; i++) s = step(s, { gas, brake });
  return s;
}

test("level equilibrium and symmetric suspension release", () => {
  const start = initialDrive("firm");
  const settled = run(start, 600);
  expect(settled.x).toBeCloseTo(0, 5);
  expect(settled.y).toBeCloseTo(0.75, 5);
  for (const a of [settled.front, settled.rear]) {
    expect(a.load).toBeCloseTo(9810, 2);
    expect(a.compression).toBeCloseTo(0.122625, 5);
  }
  let s = { ...start, y: 0.7 },
    top = s;
  for (let i = 0; i < 60; i++) {
    s = step(s, { gas: 0, brake: 0 });
    if (s.y > top.y) top = s;
  }
  expect(top.y).toBeGreaterThan(0.752);
  expect(top.y).toBeLessThan(0.757);
  expect(top.tick / 60).toBeGreaterThan(0.38);
  expect(top.tick / 60).toBeLessThan(0.52);
  expect(Math.abs(s.y - 0.75)).toBeLessThan(0.001);
});

test("brake stops on firm runout and holds a slope even when gas is pressed", () => {
  let s = initialDrive("firm");
  s.brake = 1;
  s.x = finish;
  s.vx = 10;
  s.front.omega = s.rear.omega = 25;
  let slowest = s.vx;
  for (let i = 0; i < 180; i++) {
    s = step(s, { gas: 1, brake: 1 });
    slowest = Math.min(s.vx, slowest);
  }
  expect(s.gas).toBe(0);
  expect(s.x - finish).toBeGreaterThan(6.4);
  expect(s.x - finish).toBeLessThan(9);
  expect(slowest).toBeGreaterThan(-0.001);
  expect(s.vx).toBeCloseTo(0, 4);
  const parked = initialDrive("soft");
  parked.x = 29;
  parked.brake = 1;
  parked.pitch = Math.atan(slope(parked.x));
  parked.y = height(parked.x) + 0.75 / Math.cos(parked.pitch);
  expect(Math.abs(run(parked, 600, 0, 1).x - parked.x)).toBeLessThan(0.02);
  expect(run(parked, 120).vx).toBeLessThan(0);
});

test("free fall from 60 cm above droop, single impact and bounded travel", () => {
  let s = initialDrive("soft");
  s.y = 0.75 + 0.122625 + 0.6;
  s.front.sink = 0.6;
  const landings: Drive[] = [];
  let low = s.y;
  for (let i = 0; i < 120; i++) {
    s = step(s, { gas: 0, brake: 0 });
    if (i === 18) {
      expect(s.front.load + s.rear.load).toBe(0);
      expect(s.front.sink).toBe(0.6);
      expect(s.vy).toBeCloseTo((-9.81 * 19) / 60, 6);
    }
    if (s.impact) landings.push(s);
    low = Math.min(low, s.y);
  }
  expect(landings).toHaveLength(1);
  expect(landings[0].tick).toBe(21);
  expect(landings[0].impact).toBeCloseTo(3.43, 1);
  expect(low).toBeGreaterThanOrEqual(0.75 + 0.122625 - 0.32 - 0.001);
});

test("no horizontal thrust, braking force or pitch assist during flight", () => {
  const air = initialDrive("firm");
  air.vx = 9;
  air.y = 8;
  air.pitchRate = 0.2;
  for (const gas of [0, 1]) {
    const s = run(air, 30, gas, 1 - gas);
    expect(s.pitch).toBeCloseTo(0.1, 6);
    expect(s.x).toBeCloseTo(4.5, 6);
    expect(s.vy).toBeCloseTo(-9.81 / 2, 6);
    expect(s.front.load + s.rear.load + s.front.scrub + s.rear.scrub).toBe(0);
  }
});

test("same ridge, 900 ticks from rest: spin, easing, firm crest flight and replay", () => {
  const start = initialDrive("soft");
  const stuck = run(start, 900, 1);
  expect(start).toEqual(initialDrive("soft"));
  expect(stuck.x).toBeLessThan(crest);
  expect(Math.abs(stuck.vx)).toBeLessThan(0.5);
  expect(stuck.front.sink).toBeGreaterThan(0.95);
  expect(stuck.front.slip).toBeGreaterThan(0.8);
  const recovered = run(stuck, 900, 0.7);
  expect(recovered.x).toBeGreaterThan(finish);
  expect(recovered.front.sink).toBe(0);
  let eased = start,
    firm = initialDrive("firm"),
    replay = initialDrive("soft");
  let air = 0,
    landings = 0,
    singleAxle = 0;
  const inputs = [];
  for (let i = 0; i < 900; i++) {
    const gas = Math.max(eased.front.slip, eased.rear.slip) >= 0.5 ? 0 : 1;
    inputs.push(gas);
    eased = step(eased, { gas, brake: 0 });
    firm = step(firm, { gas: 1, brake: 0 });
    if (!firm.front.load && !firm.rear.load) air++;
    if (!!firm.front.load !== !!firm.rear.load) singleAxle++;
    if (firm.impact > 0) landings++;
  }
  for (const gas of inputs) replay = step(replay, { gas, brake: 0 });
  expect(replay).toEqual(eased);
  expect(eased.x).toBeGreaterThan(finish);
  expect(firm.x).toBeGreaterThan(eased.x);
  expect(air).toBeGreaterThan(0);
  expect(singleAxle).toBeGreaterThan(0);
  expect(landings).toBe(1);
});
