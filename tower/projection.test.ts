import React from "react";
import { act, render } from "@testing-library/react-native";
import * as image from "../png";
import { REACH, STEP, TURNS } from "./game";
import { analyze, BLOCK_WIDTH } from "./physics";
import {
  camera,
  depth,
  fallPose,
  plinth,
  raster,
  rise,
  skyline,
} from "./projection";
import { TowerScene } from "./Scene";

const stack = (...xs: number[]) => xs.map((x) => ({ x, mass: 1 }));

test("تُعاد سماء آخر ثلاثة مقاسات فقط وفق آخر استخدام", () => {
  const encode = jest.spyOn(image, "png");
  try {
    for (const w of [100, 110, 120, 100, 130, 120, 100]) skyline(w, 70);
    expect(encode).toHaveBeenCalledTimes(4);
    skyline(110, 70);
    expect(encode).toHaveBeenCalledTimes(5);
  } finally {
    encode.mockRestore();
  }
});

test.each([
  [284, 208],
  [354, 312],
  [584, 340],
])(
  "تظل المعاينة داخل الإطار وتتحرك يمينًا دون انعكاس عند %i×%i",
  (width, height) => {
    for (const n of [0, 3, TURNS - 1]) {
      const blocks = stack(...Array(n).fill(0));
      const { project } = camera(width, height, blocks, REACH);
      let previous = 0;
      for (let x = -REACH; x <= REACH; x += STEP) {
        const center = project(x, n * rise).x;
        expect(center).toBeGreaterThan(previous);
        previous = center;
        for (const sign of [-1, 1]) {
          const point = project(
            x + (sign * BLOCK_WIDTH) / 2,
            (n + 1) * rise,
            (-sign * depth) / 2,
          );
          expect(point.x).toBeGreaterThan(0);
          expect(point.x).toBeLessThan(width);
          expect(point.y).toBeGreaterThan(23 + Math.min(height * 0.05, 16));
        }
      }
    }
  },
);

test("الوجه القريب أعرض، ويختلف الظل عن السطح المكشوف والشبح عن المثبّت", () => {
  const cam = camera(150, 140, [], REACH);
  const span = (z: number) =>
    cam.project(50, rise, z).x - cam.project(-50, rise, z).x;
  expect(span(depth / 2)).toBeGreaterThan(span(-depth / 2));
  const fixed = raster(cam, 0, 0, 1);
  const ghost = raster(cam, 0, 0, 1, undefined, true);
  expect(fixed.style).toEqual(ghost.style);
  expect(fixed.uri.startsWith("data:image/png;base64,iVBORw0KGgo")).toBe(true);
  expect(fixed.uri === ghost.uri).toBe(false);
  expect(fixed.uri === raster(cam, 0, 0, 1, 0).uri).toBe(false);
});

test.each([-1, 1])(
  "يتّسع المشهد لطرفي القطعة حول مفصل السقوط في اتجاه %i",
  (direction) => {
    const width = 284,
      height = 222;
    const tall = [0, 30, ...Array(TURNS - 3).fill(50), 70];
    for (const xs of [[60], [0, 30, 60, 90], tall]) {
      const blocks = stack(...xs.map((x) => x * direction));
      const state = analyze(blocks);
      expect(state.status).toBe("falling");
      if (xs === tall) expect(state.joint).toBe(1);
      const cam = camera(width, height, blocks.slice(0, -1), REACH);
      const pose = fallPose(cam, blocks, state);
      const pin = cam.project(state.pivotX, state.joint * rise, depth / 2);
      const a = (pose.degrees * Math.PI) / 180;
      if (xs.length === 1)
        expect((Math.sin(a) * BLOCK_WIDTH) / 2).toBeCloseTo(plinth);
      for (let i = state.joint; i < blocks.length; i++) {
        for (const s of [-1, 1]) {
          const p = cam.project(
            blocks[i].x + (s * BLOCK_WIDTH) / 2,
            (i + 1) * rise,
            (-s * depth) / 2,
          );
          const x =
            pin.x +
            Math.cos(a) * (p.x - pin.x) -
            direction * Math.sin(a) * (p.y - pin.y);
          const shown = width / 2 + pose.scale * (x - width / 2) + pose.shiftX;
          expect(shown).toBeGreaterThan(0);
          expect(shown).toBeLessThan(width);
        }
      }
    }
  },
);

describe("إشعار استقرار الحركة", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const props = { width: 144, height: 140, blocks: stack(0, 30, 60, 90) };
  test.each([true, false])(
    "يُرسل مرة واحدة مع خيار تقليل الحركة %s",
    (reducedMotion) => {
      const first = jest.fn(),
        latest = jest.fn();
      const screen = render(
        React.createElement(TowerScene, {
          ...props,
          reducedMotion,
          onSettled: first,
        }),
      );
      screen.rerender(
        React.createElement(TowerScene, {
          ...props,
          reducedMotion,
          onSettled: latest,
        }),
      );
      act(() => {
        jest.advanceTimersByTime(reducedMotion ? 400 : 1500);
      });
      expect(first).not.toHaveBeenCalled();
      expect(latest).toHaveBeenCalledTimes(1);
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(latest).toHaveBeenCalledTimes(1);
    },
  );
  test("لا يُرسل بعد الخروج أو في أثناء المعاينة", () => {
    const onSettled = jest.fn();
    const screen = render(
      React.createElement(TowerScene, {
        ...props,
        onSettled,
        ghost: props.blocks[3],
        blocks: props.blocks.slice(0, -1),
      }),
    );
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    screen.rerender(
      React.createElement(TowerScene, {
        ...props,
        onSettled,
        reducedMotion: false,
      }),
    );
    screen.unmount();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onSettled).not.toHaveBeenCalled();
  });
});
