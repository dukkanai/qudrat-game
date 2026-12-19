import { renderHookAsync, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMotion } from "./useMotion";
import { useSound } from "./useSound";
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
import { AccessibilityInfo, AppState, Platform } from "react-native";
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import { playEffect, stopEffects } from "./effects";

jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));
jest.mock("./audio/effects/correct.wav", () => 101);
jest.mock("./audio/effects/wrong.wav", () => 102);
jest.mock("./audio/effects/win.wav", () => 103);
jest.mock("./audio/effects/loss.wav", () => 104);

const player = {
  volume: 1,
  play: jest.fn(),
  pause: jest.fn(),
  remove: jest.fn(),
};
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  jest.clearAllMocks();
  jest
    .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
    .mockResolvedValue(false);
  jest
    .mocked(createAudioPlayer)
    .mockReturnValue(player as unknown as AudioPlayer);
  jest.mocked(setAudioModeAsync).mockResolvedValue(undefined);
});
afterEach(() => {
  stopEffects();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each([
  ["correct", 101],
  ["wrong", 102],
  ["win", 103],
  ["loss", 104],
] as const)("تشغيل أثر محلي واحد ثم تحريره %s", async (name, id) => {
  playEffect(name);
  await jest.advanceTimersByTimeAsync(1);
  expect(setAudioModeAsync).toHaveBeenCalledWith({
    allowsRecording: false,
    playsInSilentMode: false,
    interruptionMode: "mixWithOthers",
    shouldPlayInBackground: false,
  });
  expect(createAudioPlayer).toHaveBeenCalledWith(id);
  expect(player.volume).toBe(0.55);
  expect(player.play).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1300);
  expect(player.remove).toHaveBeenCalledTimes(1);
});
test("لا يتراكب صوتان والكتم يحرر المشغل فورًا", async () => {
  playEffect("wrong");
  await jest.advanceTimersByTimeAsync(1);
  playEffect("loss");
  expect(player.pause).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  stopEffects();
  expect(player.play).toHaveBeenCalledTimes(2);
  expect(player.remove).toHaveBeenCalledTimes(2);
});
test("لا يعود الصوت بعد الكتم عند تأخر التهيئة", async () => {
  let resolve!: () => void;
  jest.mocked(setAudioModeAsync).mockReturnValueOnce(
    new Promise<void>((r) => {
      resolve = r;
    }),
  );
  playEffect("correct");
  await jest.advanceTimersByTimeAsync(1);
  stopEffects();
  resolve();
  await jest.advanceTimersByTimeAsync(1);
  expect(createAudioPlayer).not.toHaveBeenCalled();
});
test("تعطل التشغيل لا يمنع المحاولة التالية", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  player.play.mockImplementationOnce(() => {
    throw Error();
  });
  expect(playEffect("correct")).toBeUndefined();
  await jest.advanceTimersByTimeAsync(1);
  expect(player.remove).toHaveBeenCalledTimes(1);
  playEffect("win");
  await jest.advanceTimersByTimeAsync(1);
  expect(player.play).toHaveBeenCalledTimes(2);
});
test("أندرويد يمزج المؤثرات دون طلب إيقاف نطق القارئ", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  playEffect("correct");
  await jest.advanceTimersByTimeAsync(1);
  expect(setAudioModeAsync).toHaveBeenCalledWith(
    expect.objectContaining({ interruptionMode: "mixWithOthers" }),
  );
  expect(player.play).toHaveBeenCalledTimes(1);
});

test("المؤثر أخفض مع قارئ الشاشة وعند تعذر معرفة حالته", async () => {
  jest
    .mocked(AccessibilityInfo.isScreenReaderEnabled)
    .mockResolvedValueOnce(true)
    .mockRejectedValueOnce(Error());
  for (const name of ["correct", "win"] as const) {
    playEffect(name);
    await jest.advanceTimersByTimeAsync(1);
    expect(player.volume).toBe(0.18);
  }
  expect(player.play).toHaveBeenCalledTimes(2);
});

test("رفض أندرويد تغيير المسار بعد ضبط المزج لا يلغي المؤثر الخافت", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  jest
    .mocked(setAudioModeAsync)
    .mockRejectedValueOnce(Error("Permission Denial: MODIFY_AUDIO_SETTINGS"));
  playEffect("correct");
  await jest.advanceTimersByTimeAsync(1);
  expect(setAudioModeAsync).toHaveBeenCalledWith(
    expect.objectContaining({ interruptionMode: "mixWithOthers" }),
  );
  expect(player.volume).toBe(0.18);
  expect(player.play).toHaveBeenCalledTimes(1);
});
test("إذا تعذر المزج أصلًا لا ينتزع المشغل تركيز الصوت", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.replaceProperty(Platform, "OS", "android");
  jest
    .mocked(setAudioModeAsync)
    .mockRejectedValueOnce(Error("module unavailable"));
  playEffect("correct");
  await jest.advanceTimersByTimeAsync(1);
  expect(createAudioPlayer).not.toHaveBeenCalled();
});
test("الخلفية توقف الصوت وتلغي نتيجة مؤجلة حتى بعد الاستئناف", async () => {
  jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
  const listener = jest.spyOn(AppState, "addEventListener");
  const { result } = await renderHookAsync(useSound);
  const change = listener.mock.calls.find(
    ([event]) => event === "change",
  )![1] as (value: string) => void;
  change("active");
  result.current.feedback(false, true);
  await jest.advanceTimersByTimeAsync(1);
  expect(player.play).toHaveBeenCalledTimes(1);
  change("background");
  change("active");
  await jest.advanceTimersByTimeAsync(500);
  expect(player.remove).toHaveBeenCalledTimes(1);
  expect(player.play).toHaveBeenCalledTimes(1);
});
test("تقليل الحركة يحترم تغيّر النظام وتفضيلًا مستقلًا ومتاحًا بعد إعادة الفتح", async () => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  const listener = jest.spyOn(AccessibilityInfo, "addEventListener");
  jest
    .mocked(AsyncStorage.getItem)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce("1");
  jest.mocked(AsyncStorage.setItem).mockResolvedValue(undefined);
  const { result, unmountAsync } = await renderHookAsync(useMotion);
  const change = listener.mock.calls.find(
    ([event]) => String(event) === "reduceMotionChanged",
  )![1] as unknown as (value: boolean) => void;
  expect(result.current.reduced).toBe(false);
  await act(async () => change(true));
  expect(result.current.reduced).toBe(true);
  await act(async () => result.current.toggle());
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  await act(async () => change(false));
  expect(result.current.reduced).toBe(false);
  await act(async () => result.current.toggle());
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(
    "solo-reduce-motion-v1",
    "1",
  );
  await unmountAsync();
  const next = await renderHookAsync(useMotion);
  expect(next.result.current.reduced).toBe(true);
});
