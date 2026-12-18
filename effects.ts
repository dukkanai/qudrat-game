import { Platform } from "react-native";
import type { AudioPlayer } from "expo-audio";

const sources = {
  correct: () => require("./audio/effects/correct.wav"),
  wrong: () => require("./audio/effects/wrong.wav"),
  win: () => require("./audio/effects/win.wav"),
  loss: () => require("./audio/effects/loss.wav"),
};
export type Effect = keyof typeof sources;

let generation = 0;
let player: AudioPlayer | undefined;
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
      // Android routing changes may require MODIFY_AUDIO_SETTINGS. Keep the playback defaults.
      if (Platform.OS === "ios")
        await audio.setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: false,
          interruptionMode: "mixWithOthers",
          shouldPlayInBackground: false,
        });
      if (generation !== ticket) return;
      player = audio.createAudioPlayer(sources[name]());
      player.play();
    })
    .catch(() => {
      if (generation === ticket) {
        stopEffects();
        unavailable();
      }
    });
}
