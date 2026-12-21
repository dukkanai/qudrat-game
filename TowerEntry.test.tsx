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
import { startTower, towerStep, TURNS, towerQuestion } from "./tower/game";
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
  expect(jest.mocked(playEffect).mock.calls.map(([id]) => id)).toEqual([
    "tower_start",
    "tower_gain",
    "tower_move",
    "tower_miss",
    "tower_gain",
    "tower_slide",
    "tower_slide",
    "tower_slide",
    "tower_loss",
    "tower_start",
  ]);
  await screen.unmountAsync();
  await launch();
  expect(screen.getByText("أفضل ارتفاع ١")).toBeTruthy();
  expect(await readTower()).toMatchObject({
    turn: 0,
    blocks: [],
    best: 1,
    phase: "question",
  });
  expect(await AsyncStorage.getItem(key)).toBe(
    JSON.stringify({ ...solo, game: null }),
  );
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
  jest.mocked(playEffect).mockClear();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("storage"));
  await answer(true);
  expect(await readTower()).toEqual(first);
  expect(playEffect).not.toHaveBeenCalled();
  await tap("إعادة المحاولة", true);
  expect(playEffect).toHaveBeenCalledTimes(1);
  await tap("يسار");
  expect(playEffect).toHaveBeenLastCalledWith("tower_slide");
  jest.mocked(playEffect).mockClear();
  await screen.unmountAsync();
  await launch();
  expect(await readTower()).toMatchObject({
    phase: "placing",
    x: -10,
    blocks: [],
  });
  expect(playEffect).not.toHaveBeenCalled();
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

test("هبوط على الحافة الآمنة ثم إكمال البرج من المدخل دون تكرار صوت الفوز", async () => {
  let game = startTower();
  for (let turn = 0; turn < TURNS - 2; turn++) {
    game = towerStep(game, { choice: towerQuestion(game)!.answer });
    game = towerStep(game, { x: 0 });
    game = towerStep(game, "place");
  }
  await AsyncStorage.setItem(towerKey, JSON.stringify(game));
  await launch();
  await answer(true);
  // Thirteen centred pieces start the next piece two steps left.
  await tap("يسار");
  await tap("يسار");
  await tap("ضع القطعة", true);
  expect(playEffect).toHaveBeenLastCalledWith("tower_special");
  await tick(700);
  await answer(true);
  // Centre on top of the last piece, three steps back from the initial drift.
  await tap("يمين");
  await tap("يمين");
  await tap("يمين");
  jest.mocked(playEffect).mockClear();
  await tap("ضع القطعة", true);
  await tick(700);
  expect(screen.getByText("بنيت البرج كاملًا!")).toBeTruthy();
  expect(await readTower()).toMatchObject({ phase: "complete", best: TURNS });
  expect(playEffect).toHaveBeenCalledTimes(1);
  expect(playEffect).toHaveBeenCalledWith("tower_win");
  await screen.unmountAsync();
  jest.mocked(playEffect).mockClear();
  await launch();
  expect(screen.getByText("بنيت البرج كاملًا!")).toBeTruthy();
  expect(playEffect).not.toHaveBeenCalled();
}, 20000);

test("الكتم أثناء الموازنة يحفظ الحركة ويمنع صوت الاحتكاك حتى إعادة التشغيل", async () => {
  await launch();
  await answer(true);
  await tap("كتم المؤثرات");
  jest.mocked(playEffect).mockClear();
  await tap("يمين");
  await tick(30000);
  expect(await readTower()).toMatchObject({ phase: "placing", x: 10 });
  expect(playEffect).not.toHaveBeenCalled();
  await tap("تشغيل المؤثرات");
  await tap("يسار");
  expect(playEffect).toHaveBeenLastCalledWith("tower_slide");
});

test("يزداد صرير الانتظار مع التحذير واحتمال السقوط ويتوقف عند النتيجة", async () => {
  await launch();
  await answer(true);
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("tower_idle0");
  for (let step = 0; step < 5; step++) await tap("يمين");
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("tower_idle1");
  await tap("يمين");
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("tower_idle2");
  await tap("ضع القطعة");
  await tick(1500);
  await tick(30000);
  expect(playEffect).toHaveBeenLastCalledWith("tower_loss");
});
