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
import { bank, current, initial, start } from "./engine";
import { read, write } from "./storage";
import { alternative, speak } from "./reading";
import { strategy } from "./strategies";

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
async function pressOption(i: number) {
  const button = screen.getAllByRole("button")[i];
  await act(async () => {
    fireEvent.press(button);
  });
  expect(screen.queryByText("السؤال التالي")).toBeNull();
  expect(screen.queryByText("عرض النتيجة")).toBeNull();
}
const tap = async (text: string) => {
  const node = screen.getByText(text);
  await act(async () => {
    fireEvent.press(node);
  });
};
function arabic() {
  const scan = (v: any) => {
    if (typeof v === "string") {
      expect(v.normalize("NFKC")).not.toMatch(/[a-z0-9\p{Cf}_]/iu);
      return;
    }
    if (v?.props)
      for (const k of ["accessibilityLabel", "accessibilityHint"])
        scan(v.props[k]);
    if (v?.children) v.children.forEach(scan);
  };
  scan(screen.toJSON());
}
async function round() {
  await renderAsync(<App />);
  await tap("ابدأ جولة المئة");
  const state = await read();
  const q = current(state);
  const options = screen.getAllByRole("button").slice(0, 4);
  expect(options.map((x) => x.props.accessibilityLabel.split("،")[0])).toEqual([
    "ألف",
    "باء",
    "جيم",
    "دال",
  ]);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
  return { state, q, options };
}
test("مرور التركيز لا يعتمد والتنشيط المتعمد يعتمد مرة واحدة", async () => {
  const { state, q, options } = await round();
  for (const option of options) {
    fireEvent(option, "focus");
    fireEvent(option, "blur");
    expect(await read()).toEqual(state);
  }
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
  arabic();
  await act(async () => {
    fireEvent.press(options[q.answer]);
  });
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
  expect((await read()).game).toMatchObject({
    answers: [q.answer],
    choice: null,
    index: 1,
    score: 4,
    correct: 1,
  });
});
test.each([true, false])(
  "ضغط خيارين قبل اكتمال الكتابة واستعادة الجولة، الأول صحيح %s",
  async (hit) => {
    const { state, q, options } = await round();
    const wrong = (q.answer + 1) % 4;
    const first = hit ? q.answer : wrong;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const storage = jest.mocked(AsyncStorage.multiSet);
    const original = storage.getMockImplementation()!;
    storage.mockImplementationOnce(async (pairs) => {
      await barrier;
      await original(pairs);
    });
    // Both activations reach the same render before React commits the busy state.
    await act(async () => {
      fireEvent.press(options[first]);
      fireEvent.press(options[hit ? wrong : q.answer]);
    });
    try {
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
      expect(await read()).toEqual(state);
      expect(playEffect).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        release();
      });
    }
    const saved = await read();
    expect(saved.game).toMatchObject({
      answers: [first],
      choice: hit ? null : first,
      score: hit ? 4 : 0,
      correct: hit ? 1 : 0,
    });
    expect(saved.history[q.id].attempts).toBe(1);
    if (hit) {
      expect(
        screen.getByText("إجابة صحيحة!", { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(screen.queryByText("إجابة صحيحة!")).toBeNull();
      expect(
        screen.getByRole("button", { name: "كتم المؤثرات" }),
      ).toBeDisabled();
      expect(screen.queryByText(current(saved).prompt)).toBeNull();
    } else {
      expect(screen.getByText("خسرت الجولة")).toBeTruthy();
      expect(screen.getByText(q.explanations[first])).toBeTruthy();
      expect(screen.getByText(strategy(q).worked)).toBeTruthy();
    }
    await screen.unmountAsync();
    await renderAsync(<App />);
    await tap(hit ? "متابعة اللعب" : "آخر نتيجة");
    await tick();
    expect(screen.getByText(current(saved).prompt)).toBeTruthy();
    if (!hit) expect(screen.getByText(q.explanations[first])).toBeTruthy();
    expect(await read()).toEqual(saved);
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
    expect(playEffect).toHaveBeenCalledTimes(1);
    arabic();
  },
);
test("تحدّي الأخطاء مغلق ثم يقدّم خطأ الجولة أولًا ويخسر من أول خطأ", async () => {
  await renderAsync(<App />);
  const locked = screen.getByRole("button", { name: "تحدّي أخطائي" });
  expect(locked).toBeDisabled();
  fireEvent.press(locked);
  expect((await read()).session).toBe(0);
  await tap("ابدأ جولة المئة");
  const first = current(await read());
  await pressOption(first.answer);
  await tick();
  const q = current(await read());
  await pressOption((q.answer + 1) % 4);
  expect(screen.getByText("٤ من ١٠٠ نقطة")).toBeTruthy();
  await tick();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    "correct",
    "wrong",
    "loss",
  ]);
  await tap("الرئيسية");
  await tap("تحدّي أخطائي");
  const review = await read();
  expect(review.game!.mode).toBe("mistakes");
  expect(new Set(review.game!.ids).size).toBe(15);
  expect(current(review).id).toBe(q.id);
  expect(screen.queryByText(q.explanations[q.answer])).toBeNull();
  const wrong = (q.answer + 2) % 4;
  await pressOption(wrong);
  expect((await read()).errors).toContainEqual({ id: q.id, choice: wrong });
  expect(screen.getByText(q.explanations[wrong])).toBeTruthy();
  await tick();
  await tap("أعد تحدّي أخطائي");
  for (let i = 0; i < 15; i++) {
    const state = await read();
    expect(state.game!.index).toBe(i);
    await pressOption(current(state).answer);
    await tick();
  }
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect((await read()).game!.score).toBe(100);
});
test("إعادة محاولة الحفظ تحتفظ بالإجابة", async () => {
  await renderAsync(<App />);
  await tap("العب على مهارة");
  await tap("النسبة المئوية");
  const q = current(await read());
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("failure"));
  await act(async () => {
    fireEvent.press(screen.getAllByRole("button")[q.answer]);
  });
  arabic();
  await tap("إعادة المحاولة");
  expect((await read()).game!.correct).toBe(1);
  expect((await read()).game!.score).toBe(0);
});
test.each(bank.map((q) => [q.id, q] as const))(
  "عرض السؤال والحل بالعربية %s",
  async (_, q) => {
    const s = start(initial(), q.lesson);
    s.game!.ids = [
      q.id,
      ...bank
        .filter((x) => x.lesson === q.lesson && x.id !== q.id)
        .slice(0, 4)
        .map((x) => x.id),
    ];
    s.history = { [q.id]: { attempts: 0, correct: 0, firstSuccess: 0 } };
    await write(s);
    await renderAsync(<App />);
    await tap("متابعة اللعب");
    expect(screen.getByText(q.prompt)).toBeTruthy();
    if (q.visual) expect(screen.getByText(alternative(q))).toBeTruthy();
    expect(screen.getAllByRole("header")[0].props.accessibilityLabel).toBe(speak(q.prompt));
    expect(screen.queryByText(strategy(q).worked)).toBeNull();
    const beforeHint = await read();
    await tap("اشرح لي");
    expect(screen.getByText(strategy(q).hint)).toBeTruthy();
    expect(screen.queryByText(strategy(q).worked)).toBeNull();
    expect(await read()).toEqual(beforeHint);
    arabic();
    const wrong = (q.answer + 1) % 4;
    await pressOption(wrong);
    expect(screen.getByText("خسرت الجولة")).toBeTruthy();
    expect(screen.getByText(q.explanations[wrong])).toBeTruthy();
    expect(screen.getByText(strategy(q).worked)).toBeTruthy();
    expect((await read()).game!.done).toBe(true);
    arabic();
  },
);
test("يتطلب المسح تأكيدًا ويستمر بعد إعادة الفتح", async () => {
  await write(start(initial()));
  await renderAsync(<App />);
  await tap("مسح تقدّمي");
  expect((await read()).session).toBe(1);
  await tap("تأكيد حذف التقدّم");
  await screen.unmountAsync();
  await renderAsync(<App />);
  screen.getByText("ابدأ جولة المئة");
  expect(screen.queryByText("متابعة اللعب")).toBeNull();
  expect(await read()).toEqual(initial());
});
test("جولة كاملة عبر الواجهة وحفظ النتيجة", async () => {
  await renderAsync(<App />);
  await tap("ابدأ جولة المئة");
  for (let j = 0; j < 15; j++) {
    const q = current(await read());
    await act(async () => {
      fireEvent.press(screen.getAllByRole("button")[q.answer]);
    });
    expect(screen.queryByText("السؤال التالي")).toBeNull();
    if (j < 14)
      expect(
        screen.getByText("إجابة صحيحة!", { includeHiddenElements: true }),
      ).toBeTruthy();
    await tick();
  }
  expect(screen.getByText("١٠٠ من ١٠٠ نقطة")).toBeTruthy();
  expect((await read()).best).toBe(100);
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    ...Array(15).fill("correct"),
    "win",
  ]);
  arabic();
});
test("كتم المؤثرات محفوظ ولا يمنع الفوز في خمسة أسئلة", async () => {
  await renderAsync(<App />);
  await tap("كتم المؤثرات");
  await screen.unmountAsync();
  await renderAsync(<App />);
  expect(screen.getByText("تشغيل المؤثرات")).toBeTruthy();
  await tap("العب على مهارة");
  await tap("النسبة المئوية");
  for (let i = 0; i < 5; i++) {
    const q = current(await read());
    await pressOption(q.answer);
    await tick();
  }
  expect((await read()).game).toMatchObject({
    won: true,
    correct: 5,
    score: 0,
  });
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect(playEffect).not.toHaveBeenCalled();
});
test("قارئ الشاشة يقرأ السؤال وحده وتعمل المؤثرات", async () => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  const focus = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => {});
  const { q } = await round();
  await tick(32);
  focus.mockClear();
  await pressOption(q.answer);
  await tick();
  await tick(32);
  const next = current(await read());
  expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
  focus.mockClear();
  expect(screen.getAllByRole("header")[0].props.accessibilityLabel).toBe(speak(next.prompt));
  expect(screen.getByText("لقد ربحت ٤ نقاط")).toBeTruthy();
  expect(screen.getByText(next.prompt)).toBeTruthy();
  await pressOption((next.answer + 1) % 4);
  await tick();
  expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
  expect(screen.getAllByRole("header")[0].props.accessibilityLabel).toContain(
    "خسرت الجولة",
  );
  focus.mockClear();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual(["correct", "wrong", "loss"]);
});
test("الكتم أثناء عرض النتيجة يلغي صوت الخسارة المعلّق", async () => {
  const { q } = await round();
  await pressOption((q.answer + 1) % 4);
  await tap("كتم المؤثرات");
  await tick();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual(["wrong"]);
});
