import React from "react";
import { AccessibilityInfo, AppState, AppStateStatus } from "react-native";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { registerRootComponent } from "expo";
import "./index";
import { initial, start, current, submit } from "./engine";
import { key, write } from "./storage";
import { kiteKey } from "./kiteStorage";
import { snakeKey } from "./snakeStorage";
import { towerKey } from "./tower/storage";
import { boutiqueKey } from "./boutique/storage";
import { crest, finish } from "./dune/ground";
import type { Drive } from "./dune/types";

jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
jest.mock("expo-gl", () => ({ GLView: require("react-native").View }));
jest.mock("./effects", () => ({
  playEffect: jest.fn(),
  stopEffects: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
  SafeAreaProvider: require("react-native").View,
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockDraw = jest.fn<void, [Drive]>();
const mockDispose = jest.fn();
const mockUpdate = jest.fn();
const mockStop = jest.fn();
jest.mock("./dune/renderer", () => ({
  makeRenderer: () => ({ draw: mockDraw, dispose: mockDispose }),
}));
jest.mock("./dune/sound", () => ({
  createMotor: () => ({ update: mockUpdate, stop: mockStop }),
}));

const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;
const listeners = new Set<(status: AppStateStatus) => void>();

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((type, listener) => {
      if (type === "change") listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    });
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => {
  listeners.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function tap(name: string) {
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name }));
  });
}
function surface() {
  fireEvent(
    screen.getByTestId("dune-surface", { includeHiddenElements: true }),
    "contextCreate",
    {},
  );
}
async function launch() {
  await renderAsync(<App />);
  fireEvent.press(screen.getByRole("tab", { name: "ألعاب" }));
  expect(mockDraw).not.toHaveBeenCalled();
  await tap("طلعة الطعس");
  surface();
}
function pedal(
  name: "بنزين" | "خفّف" | "فرامل",
  action: "touchStart" | "touchEnd" | "touchCancel",
) {
  fireEvent(screen.getByRole("button", { name }), action, {
    nativeEvent: { identifier: 1 },
  });
}
function elapsed(ms: number) {
  // The fake clock advances requestAnimationFrame and performance.now together.
  act(() => {
    jest.advanceTimersByTime(ms);
  });
  expect(screen.queryAllByText(/[a-z0-9]/i)).toHaveLength(0);
  expect(screen.queryAllByLabelText(/[a-z0-9]/i)).toHaveLength(0);
}
function lastFrame() {
  return mockDraw.mock.calls.at(-1)![0];
}

test("من الألعاب إلى الغرز على الرمل الناعم ثم تخفيف الدعسة والعبور دون تغيير التقدم", async () => {
  const state = start(initial());
  const q = current(state);
  const scored = submit(state, q.answer, q.id);
  const next = current(scored);
  await write(submit(scored, (next.answer + 1) % 4, next.id));
  const saves = [key, kiteKey, snakeKey, boutiqueKey, towerKey];
  for (const name of saves.slice(1))
    await AsyncStorage.setItem(name, JSON.stringify({ name }));
  const before = await AsyncStorage.multiGet(saves);
  await launch();
  expect(
    screen.getByRole("button", { name: "رمل ناعم", selected: true }),
  ).toBeTruthy();
  pedal("بنزين", "touchStart");
  elapsed(15000);
  expect(lastFrame()).toMatchObject({ sand: "soft", gas: 1 });
  expect(lastFrame().x).toBeLessThan(crest);
  expect(lastFrame().front.sink).toBeGreaterThan(0.9);
  expect(screen.getByText(/غرزت.*خفّف/)).toBeTruthy();
  pedal("بنزين", "touchEnd");
  pedal("خفّف", "touchStart");
  elapsed(1000);
  expect(lastFrame().gas).toBeCloseTo(0.7);
  elapsed(14000);
  expect(screen.getByText("عبرت الطعس!")).toBeTruthy();
  expect(lastFrame().x).toBeGreaterThanOrEqual(finish);
  expect(lastFrame().front.sink).toBe(0);
  await tap("الرئيسية");
  expect(screen.getByRole("button", { name: "طلعة الطعس" })).toBeTruthy();
  expect(await AsyncStorage.multiGet(saves)).toEqual(before);
});

test("على الرمل المتماسك تعبر بالدعسة الكاملة وتبدأ الإعادة من السكون", async () => {
  await launch();
  await tap("رمل متماسك");
  expect(mockDispose).toHaveBeenCalled();
  surface();
  pedal("بنزين", "touchStart");
  elapsed(15000);
  expect(lastFrame().sand).toBe("firm");
  expect(
    screen.getByRole("button", { name: "رمل متماسك", selected: true }),
  ).toBeTruthy();
  expect(screen.getByText("عبرت الطعس!")).toBeTruthy();
  await tap("إعادة");
  surface();
  elapsed(500);
  expect(screen.queryByText("عبرت الطعس!")).toBeNull();
  expect(lastFrame()).toMatchObject({ sand: "firm", x: 0, gas: 0 });
});

test("الكتم والخلفية يوقفان المحرك وتتحرر الدواسة حتى بعد المتابعة", async () => {
  await launch();
  pedal("بنزين", "touchStart");
  elapsed(1000);
  expect(mockUpdate).toHaveBeenCalled();
  mockStop.mockClear();
  await tap("كتم المؤثرات");
  expect(mockStop).toHaveBeenCalled();
  mockUpdate.mockClear();
  elapsed(500);
  expect(mockUpdate).not.toHaveBeenCalled();
  await tap("تشغيل المؤثرات");
  elapsed(500);
  expect(mockUpdate).toHaveBeenCalled();
  mockStop.mockClear();
  act(() => listeners.forEach((listener) => listener("background")));
  expect(mockStop).toHaveBeenCalled();
  const paused = lastFrame();
  expect(screen.getByText("توقف مؤقت")).toBeTruthy();
  mockUpdate.mockClear();
  elapsed(2000);
  act(() => listeners.forEach((listener) => listener("active")));
  elapsed(1000);
  expect(lastFrame().tick).toBe(paused.tick);
  expect(mockUpdate).not.toHaveBeenCalled();
  await tap("متابعة");
  elapsed(1000);
  expect(lastFrame().tick).toBe(paused.tick);
  expect(mockUpdate).not.toHaveBeenCalled();
  pedal("خفّف", "touchStart");
  elapsed(500);
  expect(lastFrame().gas).toBeCloseTo(0.7);
  pedal("خفّف", "touchEnd");
  elapsed(500);
  expect(lastFrame().gas).toBeCloseTo(0);
  pedal("بنزين", "touchStart");
  elapsed(500);
  expect(lastFrame().gas).toBeCloseTo(1);
  pedal("بنزين", "touchCancel");
  elapsed(500);
  expect(lastFrame().gas).toBeCloseTo(0);
  pedal("فرامل", "touchStart");
  elapsed(500);
  expect(lastFrame().brake).toBeCloseTo(1);
  mockStop.mockClear();
  await tap("الرئيسية");
  expect(mockDispose).toHaveBeenCalled();
  expect(mockStop).toHaveBeenCalled();
  mockDraw.mockClear();
  mockUpdate.mockClear();
  elapsed(2000);
  expect(mockDraw).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
});

test("فقدان الرسم أثناء القيادة يوقف الصوت ويعرض عودة آمنة بلا رسالة النظام", async () => {
  await launch();
  pedal("بنزين", "touchStart");
  elapsed(500);
  expect(mockUpdate).toHaveBeenCalled();
  mockStop.mockClear();
  mockDraw.mockImplementationOnce(() => {
    throw new Error("GL context lost");
  });
  elapsed(500);
  expect(screen.getByText("تعذّر رسم المشهد")).toBeTruthy();
  expect(mockStop).toHaveBeenCalled();
  expect(mockDispose).toHaveBeenCalled();
  await tap("حاول مجددًا");
  surface();
  expect(lastFrame()).toMatchObject({ tick: 0, x: 0, gas: 0 });
  pedal("بنزين", "touchStart");
  elapsed(500);
  expect(lastFrame().x).toBeGreaterThan(0);
});
