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
import { bank, current, initial, start, startMistakes, submit } from "./engine";
import { key, write } from "./storage";
import { kiteKey, writeKite } from "./kiteStorage";
import { startKite } from "./kiteEngine";
import { letters, speak } from "./reading";
import { snakeKey, readSnake, writeSnake } from "./snakeStorage";
import {
  answerSnake,
  nextSnake,
  snakeQuestion,
  startSnake,
} from "./snakeEngine";
import { strategy } from "./strategies";

function boardSounds() {
  return jest
    .mocked(playEffect)
    .mock.calls.map(([name]) => name)
    .filter(
      (name) => name.startsWith("snake_") && !name.startsWith("snake_idle"),
    );
}
function exclude(level: number) {
  return bank.filter((q) => q.level !== level).map((q) => q.id);
}
async function tap(label: string, ms = 550) {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
  if (ms) await tick(ms);
}
async function enter() {
  await renderAsync(<App />);
  expect(
    screen.getByRole("tab", { name: "ألعاب", selected: true }),
  ).toBeTruthy();
  await tap("السلم والثعبان");
  expect(screen.queryByRole("tab")).toBeNull();
}
async function reopen() {
  await screen.unmountAsync();
  await enter();
}
async function options() {
  const q = snakeQuestion((await readSnake())!);
  expect(screen.getByText(q.prompt)).toBeTruthy();
  const button = (i: number) =>
    screen.getByRole("button", {
      name: speak(letters[i] + "، " + q.choices[i]),
    });
  return { q, hit: button(q.answer), miss: button((q.answer + 1) % 4) };
}

test("يتغيّر احتكاك الانتظار مع التقدّم ويتوقف عند مغادرة اللوحة", async () => {
  await writeSnake(startSnake(exclude(2)));
  await enter();
  await tick(9000);
  expect(playEffect).toHaveBeenCalledWith("snake_idle0");
  const { hit } = await options();
  await act(async () => {
    fireEvent.press(hit);
  });
  await tick(1800);
  await tap("سؤال جديد");
  await tick(9000);
  expect(playEffect).toHaveBeenCalledWith("snake_idle1");
  await tap("الرئيسية");
  jest.mocked(playEffect).mockClear();
  await tick(20000);
  expect(playEffect).not.toHaveBeenCalled();
});
test("من أول فتحة إلى تفسير الخطأ وإعادة فتح نفس السؤال التالي", async () => {
  await enter();
  expect(await readSnake()).toBeNull();
  await tap("ابدأ من الخانة ١");
  const first = (await readSnake())!;
  await tap("اللوحة وطريقة اللعب");
  expect(screen.getByText("كيف تلعب؟")).toBeTruthy();
  await tap("العودة للسؤال");
  const { q, hit, miss } = await options();
  fireEvent(hit, "focus");
  expect(await readSnake()).toEqual(first);
  await act(async () => {
    fireEvent.press(miss);
    fireEvent.press(hit);
  });
  await tick();
  expect(
    screen.getByText(writtenStep(q.explanations[(q.answer + 1) % 4])),
  ).toBeTruthy();
  expect(screen.getByText(writtenStep(strategy(q).worked))).toBeTruthy();
  expect(await readSnake()).toMatchObject({
    position: 1,
    turns: 1,
    correct: 0,
  });
  expect(boardSounds()).toEqual(["snake_start", "snake_miss"]);
  await tap("سؤال جديد");
  const next = await readSnake();
  expect(next!.card).not.toBe(q.id);
  await reopen();
  expect(await readSnake()).toEqual(next);
  await options();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});
test("تثبيت حركة السلم قبل الرسم ومنع التكرار بعد الإغلاق", async () => {
  await writeSnake(startSnake(exclude(2)));
  await enter();
  const { hit, miss } = await options();
  await act(async () => {
    fireEvent.press(hit);
    fireEvent.press(miss);
  });
  await tick(160);
  expect(screen.getByText("تتحرّك القطعة…")).toBeTruthy();
  const saved = await readSnake();
  expect(saved).toMatchObject({
    position: 15,
    turns: 1,
    last: { from: 1, landed: 3, to: 15, kind: "ladder" },
  });
  expect(boardSounds()).toEqual([]);
  await reopen();
  expect(boardSounds()).toEqual([]);
  expect(screen.getByText(/صعدت السلم/)).toBeTruthy();
  expect(screen.queryByText("تتحرّك القطعة…")).toBeNull();
  expect(await readSnake()).toEqual(saved);
});
test.each([true, false])(
  "وقع الخانات يسبق صعود السلم مع الكتم أثناء السير %s",
  async (muted) => {
    await writeSnake(startSnake(exclude(2)));
    await enter();
    const { hit } = await options();
    await act(async () => {
      fireEvent.press(hit);
    });
    await tick(380);
    expect(boardSounds()).toEqual(["snake_move"]);
    if (muted) await tap("كتم المؤثرات", 0);
    await tick(300);
    const steps = muted ? ["snake_move"] : ["snake_move", "snake_move"];
    expect(boardSounds()).toEqual(steps);
    await tick(1000);
    expect(screen.getByText(/صعدت السلم/)).toBeTruthy();
    expect(boardSounds()).toEqual(muted ? steps : [...steps, "snake_special"]);
  },
);
test("المرور بقاعدة السلم دون توقف ينتهي بوقع عادي", async () => {
  await writeSnake(startSnake(exclude(3)));
  await enter();
  const { hit } = await options();
  await act(async () => {
    fireEvent.press(hit);
  });
  await tick(1200);
  expect((await readSnake())!.position).toBe(4);
  expect(boardSounds()).toEqual(["snake_move", "snake_move", "snake_gain"]);
});
test("رأس الثعبان وحده يهبط بالقطعة والتخزين يسبق عرض الحركة", async () => {
  const first = startSnake(exclude(2));
  const snake = nextSnake(
    answerSnake(first, snakeQuestion(first).answer),
    exclude(1),
  );
  await writeSnake(snake);
  await enter();
  const { hit } = await options();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error());
  await act(async () => {
    fireEvent.press(hit);
  });
  expect(await readSnake()).toEqual(snake);
  expect(screen.queryByText("تتحرّك القطعة…")).toBeNull();
  expect(boardSounds()).toEqual([]);
  await tap("إعادة المحاولة", 2200);
  expect(boardSounds()).toEqual(["snake_move", "snake_slide"]);
  expect(screen.getByText(/هبطت من رأس الثعبان/)).toBeTruthy();
  expect(await readSnake()).toMatchObject({
    position: 4,
    turns: 2,
    last: { from: 15, landed: 16, to: 4 },
  });
});
test("الفوز عند التجاوز محفوظ مع تقليل الحركة", async () => {
  const skip = exclude(2);
  let state = startSnake(skip);
  for (let i = 0; i < 5; i++)
    state = nextSnake(answerSnake(state, snakeQuestion(state).answer), skip);
  await writeSnake(state);
  await AsyncStorage.setItem("solo-reduce-motion-v1", "1");
  await enter();
  const { hit } = await options();
  await act(async () => {
    fireEvent.press(hit);
  });
  expect(screen.queryByText("تتحرّك القطعة…")).toBeNull();
  expect(screen.getByText(/فزت! وصلت/)).toBeTruthy();
  await tick();
  expect(boardSounds()).toEqual(["snake_win"]);
  await reopen();
  expect((await readSnake())!.phase).toBe("won");
  await tap("العب من جديد");
  expect(await readSnake()).toMatchObject({ turns: 0, position: 1 });
});
test.each(["main", "skill", "mistakes"])(
  "الاحتفاظ بحالة %s والطائرة أثناء اللعب والتنقّل",
  async (mode) => {
    const main = start(initial()),
      q = current(main);
    const active =
      mode === "skill"
        ? start(initial(), 18)
        : mode === "mistakes"
          ? startMistakes(submit(main, (q.answer + 1) % 4, q.id))
          : main;
    await write(active);
    await writeKite(startKite());
    const kite = await AsyncStorage.getItem(kiteKey);
    await enter();
    await tap("ابدأ من الخانة ١");
    if (mode !== "main")
      expect(active.game!.ids).not.toContain((await readSnake())!.card);
    await tap("الرئيسية");
    await tap("تقدّمي");
    await tap("إعدادات");
    await tap("ألعاب");
    if (mode === "main") {
      expect(screen.queryByText("متابعة جولة المئة")).toBeNull();
      expect(screen.getByText("ابدأ جولة المئة")).toBeTruthy();
      expect(JSON.parse((await AsyncStorage.getItem(key))!)).toEqual({
        ...active,
        game: null,
      });
      expect(await AsyncStorage.getItem(kiteKey)).toBe(kite);
      return;
    }
    await tap(
      mode === "skill" ? "متابعة تدريب النسبة المئوية" : "متابعة تحدّي أخطائي",
    );
    expect(
      screen.getByTestId("route-" + mode, { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId("route-" + mode)).toBeNull();
    expect(screen.getByText(current(active).prompt)).toBeTruthy();
    expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify(active));
    expect(await AsyncStorage.getItem(kiteKey)).toBe(kite);
  },
);
test("لا يستبدل الحفظ عند اختلاف خريطة الروابط", async () => {
  await writeSnake(startSnake());
  const data = JSON.parse((await AsyncStorage.getItem(snakeKey))!);
  data.layout = "{}";
  await AsyncStorage.setItem(snakeKey, JSON.stringify(data));
  await enter();
  expect(screen.getByText(/تعذّرت استعادة اللوحة/)).toBeTruthy();
  expect(await AsyncStorage.getItem(snakeKey)).toBe(JSON.stringify(data));
});
test("الرجوع بعد بطء الحفظ ينتظر الحركة المعلّقة قبل فتح اللوحة ثانية", async () => {
  const state = startSnake(exclude(2));
  await writeSnake(state);
  await enter();
  const { hit } = await options();
  let resume!: () => void;
  const actual = AsyncStorage.setItem;
  const write = jest.mocked(actual).getMockImplementation()!;
  jest.mocked(actual).mockImplementationOnce(
    (k, v) =>
      new Promise<void>((resolve) => {
        resume = () => {
          void write(k, v).then(resolve);
        };
      }),
  );
  await act(async () => {
    fireEvent.press(hit);
  });
  await tick(6100);
  expect(
    screen.getByText("تأخّر الحفظ. عند العودة ستجد آخر حركة محفوظة."),
  ).toBeTruthy();
  await tap("الرئيسية");
  await tap("السلم والثعبان");
  expect(screen.getByText("جارٍ تجهيز اللوحة")).toBeTruthy();
  await act(async () => resume());
  expect((await readSnake())!.position).toBe(15);
  expect(screen.getByText(/صعدت السلم/)).toBeTruthy();
});
