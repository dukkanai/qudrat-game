import { Platform } from "react-native";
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

const player = { play: jest.fn(), pause: jest.fn(), remove: jest.fn() };
beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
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
test("أندرويد يشغل الأثر دون تغيير إعدادات توجيه الصوت", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  playEffect("correct");
  await jest.advanceTimersByTimeAsync(1);
  expect(setAudioModeAsync).not.toHaveBeenCalled();
  expect(player.play).toHaveBeenCalledTimes(1);
});
