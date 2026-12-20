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
import { read, write } from "./storage";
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
});
afterEach(() => {
  jest.restoreAllMocks();
});

async function tap(label: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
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
  const game = start(initial());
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
  const game = start(initial());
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
