import React from "react";
import { AccessibilityInfo, BackHandler } from "react-native";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import App from "./App";
import { kiteKey } from "./kiteStorage";
import { snakeKey } from "./snakeStorage";
import { key, read, write } from "./storage";
import { startTower, towerQuestion, towerStep } from "./tower/game";
import * as towerStorage from "./tower/storage";
import { initial, start } from "./engine";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  default: () => ({
    width: 320,
    height: 640,
    scale: 2,
    fontScale: mockFontScale,
  }),
}));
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
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function pause() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}
async function tick(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
async function tap(label: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
}
async function confirmErase() {
  await tap("إعدادات");
  await tap("مسح تقدّمي");
  await tap("تأكيد حذف التقدّم");
}
function selected(name: string) {
  expect(screen.getByRole("tab", { name, selected: true })).toBeTruthy();
  expect(screen.getAllByRole("tab", { selected: false })).toHaveLength(2);
}

test("ترتيب التبويبات من اليمين وإعلان الحالي واختفاء الشريط داخل الجولة", async () => {
  await renderAsync(<App />);
  expect(screen.getByTestId("bottom-tabs")).toHaveStyle({
    direction: "rtl",
    flexDirection: "row",
  });
  expect(
    screen.getAllByRole("tab").map((t) => t.props.accessibilityLabel),
  ).toEqual(["ألعاب", "تقدّمي", "إعدادات"]);
  selected("ألعاب");
  expect(screen.queryByText("مسح تقدّمي")).toBeNull();
  expect(screen.getByRole("button", { name: "السلم والثعبان" })).toBeTruthy();
  await tap("تقدّمي");
  selected("تقدّمي");
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
    "التبويب الحالي، تقدّمي",
  );
  expect(screen.getByText("تقدّمي في المهارات")).toBeTruthy();
  await tap("ألعاب");
  await tap("ابدأ جولة المئة");
  expect(screen.queryByRole("tab")).toBeNull();
  await tap("الرئيسية");
  selected("ألعاب");
});

test("الرجوع يلغي المسح ثم يعيد الألعاب، والتأكيد وحده يمسح التقدّم ويبقي التفضيلات", async () => {
  const handlers = jest.spyOn(BackHandler, "addEventListener");
  function back() {
    act(() => {
      expect(handlers.mock.calls.at(-1)![1]()).toBe(true);
    });
  }
  const game = start(initial(), 18);
  await write(game);
  const mute = "solo-muted-v1",
    reduce = "solo-reduce-motion-v1";
  for (const key of [kiteKey, snakeKey, mute, reduce])
    await AsyncStorage.setItem(key, "1");
  await renderAsync(<App />);
  await tap("إعدادات");
  selected("إعدادات");
  await tap("مسح تقدّمي");
  expect(screen.queryByRole("tab")).toBeNull();
  back();
  selected("إعدادات");
  back();
  selected("ألعاب");
  expect(await read()).toEqual(game);
  for (const key of [kiteKey, snakeKey])
    expect(await AsyncStorage.getItem(key)).toBe("1");
  await tap("إعدادات");
  await tap("مسح تقدّمي");
  await tap("تأكيد حذف التقدّم");
  selected("ألعاب");
  expect(await read()).toEqual(initial());
  for (const key of [kiteKey, snakeKey])
    expect(await AsyncStorage.getItem(key)).toBeNull();
  for (const key of [mute, reduce])
    expect(await AsyncStorage.getItem(key)).toBe("1");
});

test("فشل مسح الألعاب يبقي التقدّم الأساسي إلى حين إعادة المحاولة", async () => {
  const game = start(initial(), 18);
  await write(game);
  await renderAsync(<App />);
  await tap("إعدادات");
  await tap("مسح تقدّمي");
  jest.mocked(AsyncStorage.multiRemove).mockRejectedValueOnce(new Error());
  await tap("تأكيد حذف التقدّم");
  expect(screen.queryByRole("tab")).toBeNull();
  expect(await read()).toEqual(game);
  await tap("إعادة المحاولة");
  selected("ألعاب");
  expect(await read()).toEqual(initial());
});

test("تلغي المهلة المسح قبل حسم تثبيت القطعة ولا يحذف الحفظ المتأخر أي تقدّم", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  const back = jest.spyOn(BackHandler, "addEventListener");
  const game = start(initial(), 18);
  await write(game);
  const tower = startTower(game);
  const placing = towerStep(tower, { choice: towerQuestion(tower)!.answer });
  await towerStorage.writeTower(placing, null);
  await renderAsync(<App />);
  await tap("برج التوازن");
  const gate = pause();
  const save = jest.mocked(AsyncStorage.setItem).getMockImplementation()!;
  jest.mocked(AsyncStorage.setItem).mockImplementationOnce(async (k, value) => {
    await gate.wait;
    await save(k, value);
  });
  try {
    await tap("ضع القطعة");
    await tick(6100);
    await tap("الألعاب");
    await confirmErase();
    await tick(120000);
    expect(screen.getByText(/أُلغي طلب المسح/)).toBeTruthy();
    expect(screen.getByText("إلغاء")).toBeTruthy();
    expect(screen.getByText("إعادة المحاولة")).toBeTruthy();
    expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
    act(() => {
      expect(back.mock.calls.at(-1)![1]()).toBe(true);
    });
    selected("إعدادات");
  } finally {
    await act(async () => {
      gate.release();
    });
  }
  expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
  expect((await towerStorage.readTower())!.blocks).toHaveLength(1);
  expect(await read()).toEqual(game);
  selected("إعدادات");
});

test("انقضاء مهلة القفل لا يمرّر المسح القديم مع إعادة المحاولة", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  await write(start(initial(), 18));
  await renderAsync(<App />);
  const gate = pause();
  jest.spyOn(towerStorage, "withTowerLock").mockImplementation(async (task) => {
    await gate.wait;
    return task();
  });
  await confirmErase();
  await tick(6100);
  await tap("إعادة المحاولة");
  expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
  await act(async () => {
    gate.release();
  });
  expect(AsyncStorage.multiRemove).toHaveBeenCalledTimes(1);
  expect(await read()).toEqual(initial());
  selected("ألعاب");
});

test("العودة بعد تعليق المؤقّت لا تبدأ الحذف المتأخر عند إتاحة القفل", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  const game = start(initial(), 18);
  await write(game);
  await renderAsync(<App />);
  const gate = pause();
  jest
    .spyOn(towerStorage, "withTowerLock")
    .mockImplementationOnce(async (task) => {
      await gate.wait;
      return task();
    });
  await confirmErase();
  jest.setSystemTime(Date.now() + 120000);
  await act(async () => {
    gate.release();
  });
  await tap("إلغاء");
  selected("إعدادات");
  expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
  expect(await read()).toEqual(game);
});

test("رفض طلب القفل يتيح الإلغاء من دون إبلاغ اللاعب بحذف جزئي", async () => {
  await renderAsync(<App />);
  jest.spyOn(towerStorage, "withTowerLock").mockRejectedValueOnce(new Error());
  await confirmErase();
  expect(screen.getByText(/تعذّر بدء مسح التقدّم/)).toBeTruthy();
  expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
  await tap("إلغاء");
  selected("إعدادات");
});

test("الرجوع بعد رفض المسح مرتين يعيد قراءة ما بقي بعد الحذف الجزئي", async () => {
  await write(start(initial(), 18));
  await renderAsync(<App />);
  expect(screen.getByText("متابعة تدريب النسبة المئوية")).toBeTruthy();
  const remove = jest.mocked(AsyncStorage.multiRemove).getMockImplementation()!;
  jest
    .mocked(AsyncStorage.multiRemove)
    .mockRejectedValueOnce(new Error())
    .mockImplementationOnce(async () => {
      await remove([key]);
      throw new Error();
    });
  await confirmErase();
  await tap("إعادة المحاولة");
  expect(screen.getByText(/تعذّر إتمام مسح التقدّم/)).toBeTruthy();
  expect(screen.queryByRole("tab")).toBeNull();
  jest.mocked(AsyncStorage.getItem).mockClear();
  await tap("العودة إلى الألعاب");
  expect(AsyncStorage.getItem).toHaveBeenCalledWith(key);
  expect(AsyncStorage.multiRemove).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("متابعة تدريب النسبة المئوية")).toBeNull();
  expect(screen.getByText("ابدأ جولة المئة")).toBeTruthy();
  selected("ألعاب");
});

test("تعذّر القراءة عند الرجوع بعد رفض المسح لا يكشف الجولة القديمة ولا يكرّر الحذف", async () => {
  const back = jest.spyOn(BackHandler, "addEventListener");
  await write(start(initial(), 18));
  await renderAsync(<App />);
  jest.mocked(AsyncStorage.multiRemove).mockRejectedValueOnce(new Error());
  await confirmErase();
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error());
  await act(async () => {
    expect(back.mock.calls.at(-1)![1]()).toBe(true);
  });
  expect(screen.getByText(/تعذرت قراءة التقدم/)).toBeTruthy();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.queryByText("متابعة تدريب النسبة المئوية")).toBeNull();
  await tap("إعادة المحاولة");
  expect(AsyncStorage.multiRemove).toHaveBeenCalledTimes(1);
  expect(screen.getByText("متابعة تدريب النسبة المئوية")).toBeTruthy();
  selected("ألعاب");
});

test("لا تتيح مهلة المسح بعد بدئه إعادة الحذف أو اللعب قبل وصول النتيجة", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  const back = jest.spyOn(BackHandler, "addEventListener");
  await write(start(initial(), 18));
  await renderAsync(<App />);
  const gate = pause();
  const remove = jest.mocked(AsyncStorage.multiRemove).getMockImplementation()!;
  jest.mocked(AsyncStorage.multiRemove).mockImplementationOnce(async (keys) => {
    await gate.wait;
    await remove(keys);
  });
  await confirmErase();
  await tick(6100);
  expect(screen.getByText(/بدأ مسح التقدّم وتأخّر تأكيده/)).toBeTruthy();
  act(() => {
    expect(back.mock.calls.at(-1)![1]()).toBe(true);
  });
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.queryByText("إعادة المحاولة")).toBeNull();
  expect(screen.queryByText("إلغاء")).toBeNull();
  await act(async () => {
    gate.release();
  });
  expect(AsyncStorage.multiRemove).toHaveBeenCalledTimes(1);
  expect(await read()).toEqual(initial());
  selected("ألعاب");
});

test("تكبير النص يعرض التسميات كاملة بصفوف داخل الشريط السفلي", async () => {
  mockFontScale = 2;
  try {
    await renderAsync(<App />);
    expect(screen.getByTestId("bottom-tabs")).toHaveStyle({
      direction: "rtl",
      flexDirection: "column",
    });
    expect(
      screen.getAllByRole("tab").map((n) => n.props.accessibilityLabel),
    ).toEqual(["ألعاب", "تقدّمي", "إعدادات"]);
    await tap("إعدادات");
    selected("إعدادات");
  } finally {
    mockFontScale = 1;
  }
});
