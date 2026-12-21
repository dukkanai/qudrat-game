import React from "react";
import { AccessibilityInfo, AppState } from "react-native";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import { registerRootComponent } from "expo";
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import AsyncStorage from "@react-native-async-storage/async-storage";
import "../index";
import { read } from "../storage";
import { current } from "../engine";

// Exercise the complete path down to the native boundary, including the
// actual scene scheduler, playback gain and removal of the preceding player.
jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
  SafeAreaProvider: require("react-native").View,
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("./effects/main_idle0.wav", () => 201);
jest.mock("./effects/main_gain.wav", () => 202);
jest.mock("./effects/skill_idle0.wav", () => 203);
const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test("من ألعاب إلى المشغّل بلا اتصال مع قطع الانتظار والخلفية والكتم والتحويل", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("offline"));
  jest
    .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  const events = jest.spyOn(AppState, "addEventListener");
  await AsyncStorage.clear();
  jest.mocked(setAudioModeAsync).mockResolvedValue(undefined);
  const calls: string[] = [];
  let active = 0,
    peak = 0;
  jest.mocked(createAudioPlayer).mockImplementation(
    (id) =>
      ({
        play() {
          calls.push("play" + id);
          peak = Math.max(peak, ++active);
        },
        pause() {
          calls.push("pause" + id);
        },
        remove() {
          active--;
          calls.push("remove" + id);
        },
      }) as unknown as AudioPlayer,
  );
  const life = (state: string) =>
    act(() => {
      for (const [kind, f] of events.mock.calls)
        if (kind === "change") (f as (x: string) => void)(state);
    });
  const tap = async (target: string | number) => {
    await act(async () => {
      fireEvent.press(
        typeof target === "number"
          ? screen.getAllByRole("button")[target]
          : screen.getByText(target),
      );
    });
  };
  const advance = async (ms: number) => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  };
  await renderAsync(<App />);
  life("active");
  await tap("ابدأ جولة المئة");
  await advance(8700);
  expect(calls).toEqual(["play201"]);
  await tap(current(await read()).answer);
  expect(calls).toEqual(["play201", "pause201", "remove201", "play202"]);
  life("background");
  expect(active).toBe(0);
  await advance(35000);
  expect(createAudioPlayer).toHaveBeenCalledTimes(2);
  life("active");
  await tap("الرئيسية");
  await tap("العب على مهارة");
  await tap("ابدأ تدريب النسبة المئوية");
  await advance(8700);
  expect(calls.at(-1)).toBe("play203");
  await tap("كتم المؤثرات");
  expect(active).toBe(0);
  await advance(35000);
  expect(createAudioPlayer).toHaveBeenCalledTimes(3);
  expect(peak).toBe(1);
  expect((await read()).best).toBe(4);
  expect(network).not.toHaveBeenCalled();
  await screen.unmountAsync();
});
