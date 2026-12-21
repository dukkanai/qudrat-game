import React from "react";
import { AccessibilityInfo } from "react-native";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { registerRootComponent } from "expo";
import "../index";
import { playEffect, stopEffects } from "../effects";
import { current } from "../engine";
import { read } from "../storage";

jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
jest.mock("../effects", () => ({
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
const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;

async function press(target: string | number) {
  const button =
    typeof target === "string"
      ? screen.getByText(target)
      : screen.getAllByRole("button")[target];
  await act(async () => {
    fireEvent.press(button);
  });
}

async function tick(ms = 650) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(async () => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  await AsyncStorage.clear();
  jest.clearAllMocks();
  await renderAsync(<App />);
  await press("العب على مهارة");
  await press("ابدأ تدريب النسبة المئوية");
  expect(playEffect).not.toHaveBeenCalled();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const cues = () => jest.mocked(playEffect).mock.calls.flat();

test("تتدرج خامات القلم مع التدريب وينتهي الفوز بإشارة واحدة", async () => {
  const turns = [
    ["skill_idle0", "skill_gain"],
    ["skill_idle0", "skill_move"],
    ["skill_idle1", "skill_gain"],
    ["skill_idle1", "skill_special"],
    ["skill_idle2", "skill_win"],
  ];
  const expected: string[] = [];
  for (const [idle, answer] of turns) {
    const saved = await read();
    await tick(9000);
    expected.push(idle);
    expect(cues()).toEqual(expected);
    expect(await read()).toEqual(saved);
    await press(current(saved).answer);
    await tick();
    expected.push(answer);
    expect(cues()).toEqual(expected);
  }
  await tick(30000);
  expect(cues()).toEqual(expected);
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect((await read()).game).toMatchObject({
    won: true,
    correct: 5,
    score: 0,
  });
});

test("تأجيل الأثر إلى نجاح الحفظ والاستئناف دون تكراره ثم مسحة واحدة للخطأ", async () => {
  const first = await read();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("تجربة"));
  await press(current(first).answer);
  await tick(30000);
  expect(cues()).toEqual([]);
  expect(await read()).toEqual(first);
  await press("إعادة المحاولة");
  await tick();
  const saved = await read();
  expect(saved.game?.correct).toBe(1);
  await screen.unmountAsync();
  await renderAsync(<App />);
  await press("متابعة تدريب النسبة المئوية");
  expect(await read()).toEqual(saved);
  expect(cues()).toEqual(["skill_gain"]);
  const q = current(saved);
  const choice = (q.answer + 1) % 4;
  await press(choice);
  await tick(30000);
  expect(cues()).toEqual(["skill_gain", "skill_loss"]);
  expect(screen.getByText("أين الخطأ؟")).toBeTruthy();
  expect(await read()).toMatchObject({
    errors: [{ id: q.id, choice }],
    game: { done: true, won: false, correct: 1, score: 0 },
  });
});

test("يتوقف الحفيف أثناء الشرح والكتم والخروج ويظل التقدم محفوظًا", async () => {
  await press("اشرح لي");
  await tick(30000);
  expect(cues()).toEqual([]);
  await press("إخفاء الشرح");
  await tick(9000);
  expect(cues()).toEqual(["skill_idle0"]);
  jest.mocked(stopEffects).mockClear();
  await press("كتم المؤثرات");
  expect(stopEffects).toHaveBeenCalled();
  await press(current(await read()).answer);
  await tick(30000);
  const saved = await read();
  expect(saved.game?.correct).toBe(1);
  await press("تشغيل المؤثرات");
  await press("الرئيسية");
  await tick(30000);
  expect(cues()).toEqual(["skill_idle0"]);
  expect(await read()).toEqual(saved);
});

test("اختيار مهارة أخرى يوقف ذيل إغلاق المقلمة فورًا", async () => {
  for (let i = 0; i < 5; i++) {
    await press(current(await read()).answer);
    await tick();
  }
  expect(cues().at(-1)).toBe("skill_win");
  jest.mocked(stopEffects).mockClear();
  await press("اختر مهارة أخرى");
  expect(stopEffects).toHaveBeenCalled();
});
