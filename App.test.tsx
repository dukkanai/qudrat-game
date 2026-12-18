import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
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
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
const tap = async (text: string) => {
  const node = await screen.findByText(text);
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
test("التركيز لا يعتمد والضغط المزدوج يحفظ الأول ويستأنف الشرح", async () => {
  render(<App />);
  await tap("ابدأ جولة المئة");
  const s = await read();
  const q = current(s);
  const options = screen.getAllByRole("button").slice(0, 4);
  expect(options.map((x) => x.props.accessibilityLabel.split("،")[0])).toEqual([
    "ألف",
    "باء",
    "جيم",
    "دال",
  ]);
  for (const button of options) fireEvent(button, "focus");
  expect((await read()).game!.choice).toBeNull();
  arabic();
  const i = (q.answer + 1) % 4;
  await act(async () => {
    fireEvent.press(options[i]);
    fireEvent.press(options[q.answer]);
  });
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
  expect((await read()).game!.choice).toBe(i);
  screen.unmount();
  render(<App />);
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
  render(<App />);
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
    render(<App />);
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
  render(<App />);
  await tap("مسح تقدّمي");
  expect((await read()).session).toBe(1);
  await tap("تأكيد حذف التقدّم");
  screen.unmount();
  render(<App />);
  await screen.findByText("ابدأ جولة المئة");
  expect(screen.queryByText("متابعة اللعب")).toBeNull();
  expect(await read()).toEqual(initial());
});
test("جولة كاملة عبر الواجهة وحفظ النتيجة", async () => {
  render(<App />);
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
