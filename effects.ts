import { AccessibilityInfo, Platform } from "react-native";
import type { AudioPlayer } from "expo-audio";

const sources = {
  correct: () => require("./audio/effects/correct.wav"),
  wrong: () => require("./audio/effects/wrong.wav"),
  win: () => require("./audio/effects/win.wav"),
  loss: () => require("./audio/effects/loss.wav"),
};
export type Effect = keyof typeof sources;

let generation = 0;
let player: Pick<AudioPlayer, "pause" | "remove"> | undefined;
let expiry: ReturnType<typeof setTimeout> | undefined;
let warned = false;

function unavailable() {
  if (!warned && __DEV__) console.warn("تعذّر تشغيل المؤثر الصوتي.");
  warned = true;
}

export function stopEffects(): void {
  generation++;
  clearTimeout(expiry);
  expiry = undefined;
  const previous = player;
  player = undefined;
  if (!previous) return;
  try {
    try {
      previous.pause();
    } finally {
      previous.remove();
    }
  } catch {
    unavailable();
  }
}

export function playEffect(name: Effect): void {
  stopEffects();
  const ticket = generation;
  // Also expire delayed native setup, so a stale cue cannot play after a mute.
  expiry = setTimeout(stopEffects, 1200);
  void Promise.resolve()
    .then(async () => {
      if (generation !== ticket) return;
      // Loading the native module is optional even when the game is already running.
      const audio: typeof import("expo-audio") = require("expo-audio");
      // Expo Audio on Android requests transient audio focus unless explicitly mixed.
      // Keep microphone, background playback and routing permissions blocked.
      const [, reader] = await Promise.all([
        audio
          .setAudioModeAsync({
            allowsRecording: false,
            playsInSilentMode: false,
            interruptionMode: "mixWithOthers",
            shouldPlayInBackground: false,
          })
          .catch((error: unknown) => {
            // SDK 55 Android assigns interruptionMode *before* touching AudioManager
            // routing. A denied route change leaves mixing active. Other failures
            // must not fall through to a player that could claim audio focus.
            if (
              Platform.OS !== "android" ||
              !/MODIFY_AUDIO_SETTINGS|setSpeakerphoneOn|setMode\b/i.test(
                String(error),
              )
            )
              throw error;
          }),
        AccessibilityInfo.isScreenReaderEnabled().catch(() => true),
      ]);
      if (generation !== ticket) return;
      const source = sources[name]();
      const volume = reader ? 0.18 : 0.55;
      if (Platform.OS === "web") {
        // Expo's web player discards the promise. Handle interrupted playback
        // and uncached files offline just like a failed native audio setup.
        const { Asset }: typeof import("expo-asset") = require("expo-asset");
        const clip = new Audio(Asset.fromModule(source).uri);
        player = clip;
        clip.volume = volume;
        await clip.play();
      } else {
        const clip = audio.createAudioPlayer(source);
        player = clip;
        clip.volume = volume;
        clip.play();
      }
    })
    .catch(() => {
      if (generation === ticket) {
        stopEffects();
        unavailable();
      }
    });
}
