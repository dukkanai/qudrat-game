import React from "react";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import App from "./App";
import { bank, current, initial, start } from "./engine";
import { read, write } from "./storage";
import { alternative } from "./reading";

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
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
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
    choice: q.answer,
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
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
    expect(await read()).toEqual(state);
    await act(async () => {
      release();
    });
    const saved = await read();
    expect(saved.game).toMatchObject({
      answers: [first],
      choice: first,
      score: hit ? 4 : 0,
      correct: hit ? 1 : 0,
    });
    expect(saved.history[q.id].attempts).toBe(1);
    await screen.unmountAsync();
    await renderAsync(<App />);
    await tap("متابعة اللعب");
    expect(
      screen.getByText(hit ? /^إجابة صحيحة/ : /^إجابة غير صحيحة/).props
        .children,
    ).toContain(q.explanations[first]);
    const restored = screen.getAllByRole("button").slice(0, 4);
    for (const button of restored) {
      expect(button).toBeDisabled();
      fireEvent.press(button);
    }
    expect(await read()).toEqual(saved);
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
    await tap("السؤال التالي");
    expect((await read()).game).toMatchObject({
      index: 1,
      answers: [first],
      score: hit ? 4 : 0,
    });
  },
);
test("استعادة الخطأ ودفتر المراجعة بسؤال مختلف", async () => {
  const { q, options } = await round();
  const i = (q.answer + 1) % 4;
  await act(async () => {
    fireEvent.press(options[i]);
  });
  await screen.unmountAsync();
  await renderAsync(<App />);
  await tap("متابعة اللعب");
  expect(screen.getByText(/إجابة غير صحيحة/).props.children).toContain(
    q.explanations[i],
  );
  arabic();
  await tap("السؤال التالي");
  expect((await read()).game!.index).toBe(1);
  await tap("الرئيسية");
  await tap("دفتر أخطائي   ·   ١");
  arabic();
  await tap("جرّب سؤالًا مختلفًا");
  await tap("إنهاء الحالي والبدء");
  expect(current(await read()).id).not.toBe(q.id);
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
    s.game!.ids = [q.id];
    s.history = { [q.id]: { attempts: 0, correct: 0, firstSuccess: 0 } };
    await write(s);
    await renderAsync(<App />);
    await tap("متابعة اللعب");
    expect(screen.getByText(q.prompt)).toBeTruthy();
    if (q.visual) expect(screen.getByText(alternative(q))).toBeTruthy();
    arabic();
    await act(async () => {
      fireEvent.press(screen.getAllByRole("button")[q.answer]);
    });
    arabic();
    await tap("عرض النتيجة");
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
    await tap(j === 14 ? "عرض النتيجة" : "السؤال التالي");
  }
  expect(screen.getByText("١٠٠ من ١٠٠ نقطة")).toBeTruthy();
  expect((await read()).best).toBe(100);
  arabic();
});
