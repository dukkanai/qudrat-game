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
import { current, initial, start, submit } from "../engine";
import { read, write } from "../storage";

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
  const prior = start(initial());
  const q = current(prior);
  await write(submit(prior, (q.answer + 1) % 4, q.id));
  await renderAsync(<App />);
  await press("تحدّي أخطائي");
  expect(current(await read()).id).toBe(q.id);
  expect(playEffect).not.toHaveBeenCalled();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("حفيف البطاقات يتدرج وتسمع إشارة واحدة لكل إجابة حتى الفوز", async () => {
  const expected: string[] = [];
  for (let i = 0; i < 15; i++) {
    const state = await read();
    expect(state.game?.index).toBe(i);
    if (i % 5 === 0) {
      await tick(9000);
      expected.push("mistakes_idle" + i / 5);
      expect(jest.mocked(playEffect).mock.calls.flat()).toEqual(expected);
      expect(await read()).toEqual(state);
    }
    await press(current(state).answer);
    await tick();
    expected.push(
      i === 4
        ? "mistakes_move"
        : i === 9
          ? "mistakes_special"
          : i === 14
            ? "mistakes_win"
            : "mistakes_gain",
    );
    expect(jest.mocked(playEffect).mock.calls.flat()).toEqual(expected);
  }
  await tick(30000);
  expect(playEffect).toHaveBeenCalledTimes(expected.length);
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect(await read()).toMatchObject({
    best: 0,
    mistakesBest: 100,
    game: { won: true, score: 100 },
  });
});

test("لا ختم قبل نجاح الحفظ ولا تكرار عند الاستئناف والخسارة", async () => {
  const state = await read();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("تجربة"));
  await press(current(state).answer);
  expect(playEffect).not.toHaveBeenCalled();
  expect(await read()).toEqual(state);
  await press("إعادة المحاولة");
  await tick();
  const saved = await read();
  expect(saved.game).toMatchObject({ index: 1, score: 4 });
  await screen.unmountAsync();
  await renderAsync(<App />);
  await press("متابعة تحدّي أخطائي");
  expect(await read()).toEqual(saved);
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual(["mistakes_gain"]);
  await press((current(saved).answer + 1) % 4);
  await tick(30000);
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    "mistakes_gain",
    "mistakes_loss",
  ]);
  expect(await read()).toMatchObject({
    mistakesBest: 4,
    game: { score: 4, won: false, done: true },
  });
});

test("كتم الحفيف يوقفه فورًا ويستمر الحفظ ولا يتسرب الصوت إلى الرئيسية", async () => {
  await tick(9000);
  expect(playEffect).toHaveBeenCalledWith("mistakes_idle0");
  jest.mocked(stopEffects).mockClear();
  await press("كتم المؤثرات");
  expect(stopEffects).toHaveBeenCalled();
  await tick(30000);
  await press(current(await read()).answer);
  await tick();
  expect((await read()).game?.score).toBe(4);
  await press("تشغيل المؤثرات");
  await press("الرئيسية");
  await tick(30000);
  expect(playEffect).toHaveBeenCalledTimes(1);
  const saved = await read();
  await press("ابدأ جولة المئة");
  await press("إنهاء اللعب والبدء من جديد");
  await tick(9000);
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    "mistakes_idle0",
    "main_idle0",
  ]);
  expect(await read()).toMatchObject({
    errors: saved.errors,
    mistakesBest: 4,
    game: { mode: "main", index: 0 },
  });
});
