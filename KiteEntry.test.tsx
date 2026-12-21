import { writtenStep } from "./reading";
import React from "react";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { registerRootComponent } from "expo";
import "./index";
import { playEffect } from "./effects";
jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
jest.mock("./effects", () => ({
  playEffect: jest.fn(),
  stopEffects: jest.fn(),
}));
const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
  SafeAreaProvider: require("react-native").View,
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
// Resolve lazy React Native exports during module loading, before timed interactions.
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  View,
} from "react-native";
void [AccessibilityInfo, Pressable, ScrollView, StatusBar, Text, View];

beforeEach(async () => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  jest
    .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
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
async function tick(ms = 650) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
import { current, initial, start, startMistakes, submit } from "./engine";
import { key, write } from "./storage";
import { kiteKey, writeKite } from "./kiteStorage";
import { Kite, kiteQuestion, startKite } from "./kiteEngine";
import { letters, speak } from "./reading";
import { strategy } from "./strategies";

const deck = () => startKite(["up", "up", "down", "up", "down"]);
async function saved(): Promise<Kite> {
  return JSON.parse((await AsyncStorage.getItem(kiteKey))!);
}
async function tap(label: string, ms = 1000) {
  const button = screen.getByText(label);
  await act(async () => {
    fireEvent.press(button);
  });
  if (ms) await tick(ms);
}
async function open() {
  await renderAsync(<App />);
  await tap("خيط الريح");
}
const release = "أرخِ الخيط",
  pull = "شُدّ الخيط";
async function eligible() {
  let s = start(initial());
  while (!s.game!.done) {
    const q = current(s);
    s = submit(s, q.answer, q.id);
  }
  await write(s);
  await writeKite(deck());
  await open();
  await tap(release);
  await tap(release);
  expect(screen.getByText("استراحة الريح")).toBeTruthy();
  return JSON.stringify(s);
}

test("إغلاق منتصف الحركة بعد ضغطتين ثم فوز بلا سؤال وإعادة تدريب", async () => {
  await writeKite(deck());
  await open();
  const a = screen.getByText(release),
    b = screen.getByText(pull);
  await act(async () => {
    fireEvent.press(a);
    fireEvent.press(b);
  });
  await tick(220);
  expect(screen.getByText("الطائرة تتحرّك…")).toBeTruthy();
  expect((await saved()).moves).toEqual(["release"]);
  expect(playEffect).toHaveBeenCalledTimes(1);
  expect(playEffect).toHaveBeenCalledWith("kite_slide");
  await screen.unmountAsync();
  await open();
  expect(screen.queryByText("الطائرة تتحرّك…")).toBeNull();
  for (const label of [release, release, release, pull]) await tap(label);
  expect(screen.getByText("بلغت الراية!")).toBeTruthy();
  expect(await saved()).toMatchObject({
    height: 14,
    best: 5,
    boostedBest: null,
  });
  await tick(300);
  expect(playEffect).toHaveBeenCalledWith("kite_win");
  await tap("نفس الرياح · تدريب بلا تسجيل");
  expect(playEffect).toHaveBeenCalledWith("kite_start");
  for (let i = 0; i < 5; i++) await tap(pull);
  expect(playEffect).toHaveBeenCalledWith("kite_move");
  expect(screen.getByText("انتهت الهبّات قبل الراية")).toBeTruthy();
  expect(await saved()).toMatchObject({
    height: 9,
    best: 5,
    practice: true,
    winds: deck().winds,
  });
  await tick(300);
  expect(playEffect).toHaveBeenCalledWith("kite_loss");
  expect(await AsyncStorage.getItem(key)).toBeNull();
  await tap("رياح جديدة");
  expect(await saved()).toMatchObject({ moves: [], best: 5, practice: false });
});
test.each(["سهل", "متوسط", "صعب"])("المكافأة الفعلية بعد %s", async (label) => {
  const before = await eligible();
  await tap(label);
  const k = await saved(),
    q = kiteQuestion(k)!;
  expect(screen.getByText(q.prompt)).toBeTruthy();
  await act(async () => {
    fireEvent.press(
      screen.getByRole("button", {
        name: speak(letters[q.answer] + "، " + q.choices[q.answer]),
      }),
    );
  });
  await tick();
  expect(playEffect).toHaveBeenCalledWith("kite_gain");
  await tap("عودة للطيران");
  if (q.level !== 2) await tap("عاين الهبّة المقبلة");
  if (q.level !== 1) await tap("فعّل الواقي");
  expect(playEffect).toHaveBeenCalledWith("kite_special");
  await screen.unmountAsync();
  await open();
  if (q.level !== 2)
    expect(screen.getByText("الهَبّة المقبلة هابطة")).toBeTruthy();
  if (q.level !== 1) expect(screen.getByText(/الواقي مفعّل/)).toBeTruthy();
  jest.mocked(playEffect).mockClear();
  await tap(release);
  expect(playEffect).toHaveBeenCalledWith(
    q.level === 1 ? "kite_miss" : "kite_special",
  );
  expect((await saved()).height).toBe(q.level === 1 ? 6 : 8);
  await tap(release);
  await tap(pull);
  expect(await saved()).toMatchObject({
    phase: "won",
    best: null,
    boostedBest: 5,
  });
  expect(await AsyncStorage.getItem(key)).toBe(before);
});
test("خطأ البطاقة محفوظ مع التفسير بلا تكلفة ثم مسح صريح", async () => {
  const before = await eligible();
  await tap("صعب");
  const q = kiteQuestion(await saved())!,
    i = (q.answer + 1) % 4;
  await act(async () => {
    fireEvent.press(
      screen.getByRole("button", {
        name: speak(letters[i] + "، " + q.choices[i]),
      }),
    );
  });
  expect(playEffect).toHaveBeenCalledWith("kite_miss");
  await screen.unmountAsync();
  await open();
  expect(screen.getByText(writtenStep(q.explanations[i]))).toBeTruthy();
  expect(screen.getByText(writtenStep(strategy(q).worked))).toBeTruthy();
  await tap("عودة للطيران");
  expect(await saved()).toMatchObject({
    height: 10,
    moves: ["release", "release"],
    shield: "none",
    preview: "none",
  });
  expect(await AsyncStorage.getItem(key)).toBe(before);
  await tap("الرئيسية");
  await tap("إعدادات");
  await tap("مسح تقدّمي");
  expect(await saved()).toBeTruthy();
  await tap("تأكيد حذف التقدّم");
  expect(await AsyncStorage.getItem(kiteKey)).toBeNull();
});
test("تجاوز البطاقة دون تغيير التقدم", async () => {
  const before = await eligible();
  await tap("واصل بلا بطاقة");
  expect(await saved()).toMatchObject({
    height: 10,
    phase: "play",
    card: null,
  });
  expect(await AsyncStorage.getItem(key)).toBe(before);
});
test.each(["main", "mistakes"])(
  "حماية التقدم بعد مغادرة %s مع تقليل الحركة",
  async (mode) => {
    const s = start(initial()),
      q = current(s);
    const miss = submit(s, (q.answer + 1) % 4, q.id);
    const active = mode === "main" ? start(miss) : startMistakes(miss);
    await write(active);
    await writeKite(deck());
    await AsyncStorage.setItem("solo-reduce-motion-v1", "1");
    await open();
    await tap(pull, 0);
    expect(screen.queryByText("الطائرة تتحرّك…")).toBeNull();
    await tick();
    await tap(release);
    expect((await saved()).phase).toBe(mode === "main" ? "offer" : "play");
    await tap("الرئيسية");
    if (mode === "main") {
      expect(screen.queryByText("متابعة جولة المئة")).toBeNull();
      expect(JSON.parse((await AsyncStorage.getItem(key))!)).toEqual({
        ...active,
        game: null,
      });
      return;
    }
    await tap("متابعة تحدّي أخطائي");
    expect(screen.getByText(current(active).prompt)).toBeTruthy();
    expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify(active));
  },
);
test("إعادة حفظ القرار نفسه عند تعذر الكتابة", async () => {
  await writeKite(deck());
  await open();
  const winds = (await saved()).winds;
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error());
  await tap(release);
  expect((await saved()).moves).toEqual([]);
  expect(playEffect).not.toHaveBeenCalled();
  await tap("إعادة المحاولة");
  expect(playEffect).toHaveBeenCalledTimes(1);
  expect(playEffect).toHaveBeenCalledWith("kite_slide");
  expect(await saved()).toMatchObject({ winds, moves: ["release"] });
});

test("الكتم أثناء الطيران يمنع المؤثرات مع حفظ الحركة", async () => {
  await writeKite(deck());
  await open();
  await tap("كتم المؤثرات");
  jest.mocked(playEffect).mockClear();
  await tap(release);
  await tick(12000);
  expect(playEffect).not.toHaveBeenCalled();
  expect((await saved()).height).toBe(5);
  await tap("تشغيل المؤثرات");
  await tap(pull);
  expect(playEffect).toHaveBeenCalledWith("kite_move");
});

test("مع تقليل الحركة يُسمع حسم الرحلة وحده على الهبّة الأخيرة", async () => {
  await writeKite(deck());
  await AsyncStorage.setItem("solo-reduce-motion-v1", "1");
  await open();
  for (const label of [release, release, release, release]) await tap(label);
  jest.mocked(playEffect).mockClear();
  await tap(pull);
  expect((await saved()).phase).toBe("won");
  expect(jest.mocked(playEffect).mock.calls).toEqual([["kite_win"]]);
});

test("تتصاعد الريح عند الانتظار وتتوقف عند مغادرة الرحلة", async () => {
  await writeKite(deck());
  await open();
  for (const level of [0, 1, 2]) {
    if (level) await tap(release);
    jest.mocked(playEffect).mockClear();
    await tick(8500);
    expect(playEffect).toHaveBeenCalledWith("kite_idle" + level);
  }
  await tap("الرئيسية");
  jest.mocked(playEffect).mockClear();
  await tick(30000);
  expect(playEffect).not.toHaveBeenCalled();
});
