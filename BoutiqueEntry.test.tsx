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
import { start, initial } from "./engine";
import { write, key } from "./storage";
import { letters, speak } from "./reading";
import { strategy } from "./strategies";
import { readBoutique, boutiqueKey } from "./boutique/storage";
import { ticketQuestion } from "./boutique/lessons";
import { solutions } from "./boutique/orders";
import { brief, labels, stock } from "./boutique/model";
import { catalog } from "./boutique/catalog";

async function tap(label: string | RegExp) {
  const n = screen.getByText(label);
  await act(async () => {
    fireEvent.press(n);
  });
  await tick(450);
}
async function enter() {
  await renderAsync(<App />);
  expect(
    screen.getByRole("tab", { name: "ألعاب", selected: true }),
  ).toBeTruthy();
  await tap("بوتيك اللمسة");
  expect(screen.queryByRole("tab")).toBeNull();
}
async function reopen() {
  await screen.unmountAsync();
  await enter();
}
async function question(correct: boolean) {
  const b = await readBoutique();
  const q = ticketQuestion(b.lessons!.tickets[b.station]);
  const wrong = (q.answer + 1) % 4;
  const option = (i: number) =>
    screen.getByRole("button", {
      name: speak(letters[i] + "، " + q.choices[i]),
    });
  const one = option(correct ? q.answer : wrong),
    two = option(correct ? wrong : q.answer);
  jest.mocked(playEffect).mockClear();
  fireEvent(one, "focus");
  expect((await readBoutique()).lessons!.tickets[b.station].choice).toBeNull();
  await act(async () => {
    fireEvent.press(one);
    fireEvent.press(two);
  });
  await tick(450);
  expect((await readBoutique()).lessons!.tickets[b.station].choice).toBe(
    correct ? q.answer : wrong,
  );
  expect(playEffect).toHaveBeenCalledTimes(1);
  expect(playEffect).toHaveBeenCalledWith(
    correct ? "boutique_gain" : "boutique_miss",
  );
  if (!correct) {
    expect(screen.getByText(writtenStep(q.explanations[wrong]))).toBeTruthy();
    expect(screen.getByText(writtenStep(strategy(q).worked))).toBeTruthy();
  }
}

test("من ألعاب إلى التسليم مجانًا بعد ثلاثة أخطاء واستئناف الخزانة والدوران", async () => {
  const active = start(initial(), 18);
  await write(active);
  await enter();
  await tap("استلمي أول طلبية");
  expect(playEffect).toHaveBeenLastCalledWith("boutique_start");
  const startState = await readBoutique();
  expect(stock(startState)).toBe(40);
  expect(
    startState.lessons!.tickets.every((t) => !active.game!.ids.includes(t.id)),
  ).toBe(true);
  for (let i = 0; i < 3; i++) {
    await tap(/^المحطة /);
    await question(false);
    if (i === 1) await reopen();
    await tap("متابعة مجانًا");
  }
  for (const p of solutions(brief(startState), 40)[0][0]) {
    const item = catalog[p.id];
    await tap(labels[item.slot]);
    await tap(item.name);
  }
  await tap("↻");
  expect(playEffect).toHaveBeenLastCalledWith("boutique_move");
  expect((await readBoutique()).angle).toBe(45);
  await tap("حفظ الطقم");
  expect(playEffect).toHaveBeenLastCalledWith("boutique_special");
  await reopen();
  await tap("استخدمي الطقم ١");
  await tap("تسليم الطلبية");
  expect(playEffect).toHaveBeenLastCalledWith("boutique_win");
  expect(screen.getByText("تم تسليم الطلبية!")).toBeTruthy();
  jest.mocked(playEffect).mockClear();
  await reopen();
  expect(playEffect).not.toHaveBeenCalled();
  expect((await readBoutique()).page).toBe("receipt");
  await tap("استلمي الطلبية التالية");
  expect(stock(await readBoutique())).toBe(42);
  const two = solutions(brief(await readBoutique()), 40)[0];
  expect(two.length).toBe(2);
  for (const [active, look] of two.entries()) {
    if (active) await tap("الطقم الثاني");
    for (const p of look) {
      await tap(labels[catalog[p.id].slot]);
      await tap(catalog[p.id].name);
    }
  }
  await reopen();
  expect((await readBoutique()).looks).toEqual(two);
  for (let i = 0; i < 3; i++) {
    await tap(/^المحطة /);
    await question(i !== 1);
    await tap(i === 1 ? "متابعة مجانًا" : "العودة للتنسيق");
  }
  await tap("تسليم الطلبية");
  await reopen();
  const receipt = await readBoutique();
  expect(receipt.page).toBe("receipt");
  expect(receipt.badges.length).toBe(1);
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify(active));
}, 30000);

test("حفظ أثر المساعدة والمزايا بعد انقطاع ورفض تكرار المنح", async () => {
  await enter();
  await tap("استلمي أول طلبية");
  await tap(/^المحطة /);
  await question(true);
  await tap("العودة للتنسيق");
  expect(stock(await readBoutique())).toBe(48);
  await tap(/^المحطة /);
  await question(true);
  await reopen();
  await tap("خصم ١٠٪");
  expect(playEffect).toHaveBeenLastCalledWith("boutique_special");
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("boutique_idle2");
  await tap(/^المحطة /);
  await tap("اشرح لي");
  await tap("إخفاء الشرح");
  await reopen();
  await question(true);
  await reopen();
  expect((await readBoutique()).badges).toEqual([]);
  await tap("العودة للتنسيق");
  const b = await readBoutique();
  expect(b).toMatchObject({ station: 3, benefit: "discount", extra: 0 });
  expect(stock(b)).toBe(49);
  expect(await AsyncStorage.getItem(key)).toBeNull();
  expect(playEffect).toHaveBeenCalledWith("boutique_gain");
}, 30000);

test("تعثر الكتابة يحتفظ بالقرار وبالمخزون حتى إعادة الحفظ والمسح المؤكد", async () => {
  await enter();
  await tap("استلمي أول طلبية");
  const before = await readBoutique();
  jest.mocked(playEffect).mockClear();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error());
  await tap(catalog[0].name);
  expect(await readBoutique()).toEqual(before);
  expect(playEffect).not.toHaveBeenCalled();
  await tap("إعادة المحاولة");
  expect(playEffect).toHaveBeenCalledTimes(1);
  expect(playEffect).toHaveBeenCalledWith("boutique_move");
  expect((await readBoutique()).looks[0][0].id).toBe(0);
  await tap("الرئيسية");
  await tap("إعدادات");
  await tap("مسح تقدّمي");
  expect(await AsyncStorage.getItem(boutiqueKey)).not.toBeNull();
  await tap("تأكيد حذف التقدّم");
  expect(await AsyncStorage.getItem(boutiqueKey)).toBeNull();
}, 15000);

test("حفيف التنسيق يتوقف عند السؤال والكتم والخروج", async () => {
  await enter();
  await tap("استلمي أول طلبية");
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("boutique_idle0");
  await tap(/^المحطة /);
  expect(playEffect).toHaveBeenLastCalledWith("boutique_slide");
  jest.mocked(playEffect).mockClear();
  await tick(25000);
  expect(playEffect).not.toHaveBeenCalled();
  await question(true);
  await tap("العودة للتنسيق");
  await tick(9000);
  expect(playEffect).toHaveBeenLastCalledWith("boutique_idle1");
  await tap("كتم المؤثرات");
  jest.mocked(playEffect).mockClear();
  await tap("↻");
  await tick(25000);
  expect((await readBoutique()).angle).toBe(45);
  expect(playEffect).not.toHaveBeenCalled();
  await tap("تشغيل المؤثرات");
  await tap("الرئيسية");
  await tick(25000);
  expect(playEffect).not.toHaveBeenCalled();
}, 15000);
