import React from "react";
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  View,
} from "react-native";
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
void [AccessibilityInfo, Pressable, ScrollView, StatusBar, Text, View];
const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;
const sounds = () => jest.mocked(playEffect).mock.calls.flat();

async function tick(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function press(node: ReturnType<typeof screen.getByText>) {
  await act(async () => {
    fireEvent.press(node);
  });
}

async function answer(hit: boolean) {
  const q = current(await read());
  await press(
    screen.getAllByRole("button")[hit ? q.answer : (q.answer + 1) % 4],
  );
  await tick(650);
}

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  await AsyncStorage.clear();
  jest.clearAllMocks();
  await renderAsync(<App />);
  await press(screen.getByText("ابدأ جولة المئة"));
  expect(sounds()).toEqual([]);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("وقع الخطوات والقوسان والبوابة تتبع التقدم المحفوظ، وينتهي الانتظار بالفوز", async () => {
  for (let stage = 0; stage < 3; stage++) {
    await tick(9000);
    expect(playEffect).toHaveBeenLastCalledWith("main_idle" + stage);
    for (let i = 0; i < 5; i++) await answer(true);
    expect((await read()).game?.score).toBe([20, 50, 100][stage]);
  }
  await tick(30000);
  expect(sounds()).toEqual([
    "main_idle0",
    "main_gain",
    "main_move",
    "main_gain",
    "main_move",
    "main_special",
    "main_idle1",
    "main_move",
    "main_gain",
    "main_move",
    "main_gain",
    "main_special",
    "main_idle2",
    "main_gain",
    "main_move",
    "main_gain",
    "main_move",
    "main_win",
  ]);
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
});

test("الخسارة عند القوس لا تكرر صوته ولا تعيد تشغيله عند فتح النتيجة", async () => {
  for (let i = 0; i < 5; i++) await answer(true);
  expect(playEffect).toHaveBeenLastCalledWith("main_special");
  jest.mocked(playEffect).mockClear();
  await answer(false);
  const saved = await read();
  expect(saved.game).toMatchObject({ done: true, won: false, score: 20 });
  await screen.unmountAsync();
  await renderAsync(<App />);
  await press(screen.getByText("نتيجة جولة المئة"));
  await tick(30000);
  expect(sounds()).toEqual(["main_loss"]);
  expect(await read()).toEqual(saved);
});

test("الانتظار محدود والكتم يوقفه فوراً وتستمر الإجابات من دون صوت", async () => {
  await tick(60000);
  expect(sounds()).toEqual(["main_idle0", "main_idle1"]);
  await answer(true);
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("main_idle0");
  jest.mocked(stopEffects).mockClear();
  await press(screen.getByText("كتم المؤثرات"));
  expect(stopEffects).toHaveBeenCalled();
  jest.mocked(playEffect).mockClear();
  await tick(30000);
  await answer(true);
  await answer(false);
  expect(sounds()).toEqual([]);
  expect((await read()).game).toMatchObject({ done: true, score: 8 });
});

test("ينقطع هواء الدرج عند الخروج ولا يتسرب إلى تدريب المهارة", async () => {
  await answer(true);
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("main_idle0");
  jest.mocked(stopEffects).mockClear();
  await press(screen.getByText("الرئيسية"));
  expect(stopEffects).toHaveBeenCalled();
  expect((await read()).game).toBeNull();
  jest.mocked(playEffect).mockClear();
  await press(screen.getByText("العب على مهارة"));
  await press(screen.getByText("ابدأ تدريب النسبة المئوية"));
  await tick(30000);
  expect(sounds().length).toBeGreaterThan(0);
  expect(sounds().every((sound) => sound.startsWith("skill_"))).toBe(true);
  expect((await read()).best).toBe(4);
});
