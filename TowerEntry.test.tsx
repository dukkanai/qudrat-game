import React from "react";
import { AccessibilityInfo, BackHandler } from "react-native";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { registerRootComponent } from "expo";
import "./index";
import { initial, start } from "./engine";
import { key, write } from "./storage";
import { letters, speak, writtenStep } from "./reading";
import { towerQuestion } from "./tower/game";
import { readTower, towerKey } from "./tower/storage";
import { playEffect } from "./effects";

jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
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
const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function tick(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
async function tap(name: string, twice = false) {
  const control = screen.getByRole("button", { name });
  await act(async () => {
    fireEvent.press(control);
    if (twice) fireEvent.press(control);
  });
}
async function launch() {
  await renderAsync(<App />);
  await act(async () => {
    fireEvent.press(screen.getByRole("tab", { name: "ألعاب" }));
  });
  await tap("برج التوازن");
}
async function answer(hit: boolean) {
  const q = towerQuestion((await readTower())!)!;
  const i = hit ? q.answer : (q.answer + 1) % 4;
  expect(screen.getByText(q.prompt)).toBeTruthy();
  await tap(speak(letters[i] + "، " + q.choices[i]), true);
  return writtenStep(q.explanations[i]);
}

test("من تبويب الألعاب حتى الانهيار والإعادة، لا يكرّر الضغط قطعة ولا يغيّر الخطأ موضعًا", async () => {
  const solo = start(initial());
  await write(solo);
  await launch();
  await answer(true);
  expect(
    screen.getByTestId("tower-preview-stable", { includeHiddenElements: true }),
  ).toBeTruthy();
  await tap("ضع القطعة", true);
  expect((await readTower())!.blocks).toHaveLength(1);
  await tick(700);
  const before = (await readTower())!;
  const reason = await answer(false);
  expect(screen.getByText(reason)).toBeTruthy();
  expect(screen.queryByText("ضع القطعة")).toBeNull();
  expect(
    screen.queryByTestId("tower-moving", { includeHiddenElements: true }),
  ).toBeNull();
  expect(await readTower()).toMatchObject({
    blocks: before.blocks,
    best: 1,
    x: before.x,
  });
  await tap("السؤال التالي", true);
  await answer(true);
  await tap("يمين");
  await tap("يمين");
  expect(
    screen.getByTestId("tower-preview-warning", {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  await tap("يمين");
  expect(
    screen.getByTestId("tower-preview-falling", {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(screen.getByText(/ستسقط/)).toBeTruthy();
  expect(
    screen.getByTestId("tower-pivot", { includeHiddenElements: true }),
  ).toBeTruthy();
  await tap("ضع القطعة", true);
  expect(
    screen.getByTestId("tower-moving", { includeHiddenElements: true }),
  ).toBeTruthy();
  await tick(1500);
  expect(screen.getByText("اختلّ التوازن")).toBeTruthy();
  await tap("العب من جديد", true);
  await screen.unmountAsync();
  await launch();
  expect(screen.getByText("أفضل ارتفاع ١")).toBeTruthy();
  expect(await readTower()).toMatchObject({
    turn: 0,
    blocks: [],
    best: 1,
    phase: "question",
  });
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify(solo));
}, 20000);

test("لا تُعاد كتابة البرج بعد مغادرة قراءة بطيئة ومسح التقدم", async () => {
  const back = jest.spyOn(BackHandler, "addEventListener");
  await renderAsync(<App />);
  let release!: () => void;
  const delayed = new Promise<null>((resolve) => {
    release = () => resolve(null);
  });
  jest.mocked(AsyncStorage.getItem).mockImplementationOnce(() => delayed);
  await tap("برج التوازن");
  act(() => {
    expect(back.mock.calls.at(-1)![1]()).toBe(true);
  });
  expect(screen.getByText("جارٍ تجهيز البرج")).toBeTruthy();
  await tick(6200);
  act(() => {
    expect(back.mock.calls.at(-1)![1]()).toBe(true);
  });
  await act(async () => {
    fireEvent.press(screen.getByRole("tab", { name: "إعدادات" }));
  });
  await tap("مسح تقدّمي");
  await tap("تأكيد حذف التقدّم");
  await act(async () => {
    release();
  });
  expect(await AsyncStorage.getItem(towerKey)).toBeNull();
});

test("فشل الحفظ يتيح إعادة القرار مرة واحدة، والاستئناف يستعيد الموضع ولا يعيد المؤثر", async () => {
  await AsyncStorage.setItem("solo-reduce-motion-v1", "1");
  await launch();
  const first = await readTower();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("storage"));
  await answer(true);
  expect(await readTower()).toEqual(first);
  expect(playEffect).not.toHaveBeenCalled();
  await tap("إعادة المحاولة", true);
  expect(playEffect).toHaveBeenCalledTimes(1);
  await tap("يسار");
  await screen.unmountAsync();
  await launch();
  expect(await readTower()).toMatchObject({
    phase: "placing",
    x: -10,
    blocks: [],
  });
  expect(playEffect).toHaveBeenCalledTimes(1);
  await tap("ضع القطعة");
  await tick(250);
  expect(screen.getByText("الارتفاع ١")).toBeTruthy();
  expect(
    screen.getByText(towerQuestion((await readTower())!)!.prompt),
  ).toBeTruthy();
});

test("التعارض يلغي القرار القديم وتفتح إعادة المحاولة أحدث موضع دون مؤثر", async () => {
  await launch();
  await answer(true);
  const t = (await readTower())!;
  const newer = { ...t, x: -10 };
  await AsyncStorage.setItem(towerKey, JSON.stringify(newer));
  jest.mocked(playEffect).mockClear();
  await tap("ضع القطعة", true);
  expect(screen.getByText(/تغيّر حفظ البرج/)).toBeTruthy();
  expect(await readTower()).toEqual(newer);
  await tap("إعادة المحاولة", true);
  expect(screen.getByText(/الموضع نحو اليسار/)).toBeTruthy();
  expect(playEffect).not.toHaveBeenCalled();
  await tap("ضع القطعة", true);
  await tick(700);
  expect(await readTower()).toMatchObject({
    best: 1,
    turn: 1,
    blocks: [{ x: -10, mass: 1 }],
  });
});
