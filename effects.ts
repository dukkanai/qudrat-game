import { AccessibilityInfo, Platform } from "react-native";
import type { AudioPlayer } from "expo-audio";

const sources = {
  boutique_gain: () => require("./audio/effects/boutique_gain.wav"),
  boutique_idle0: () => require("./audio/effects/boutique_idle0.wav"),
  boutique_idle1: () => require("./audio/effects/boutique_idle1.wav"),
  boutique_idle2: () => require("./audio/effects/boutique_idle2.wav"),
  boutique_miss: () => require("./audio/effects/boutique_miss.wav"),
  boutique_move: () => require("./audio/effects/boutique_move.wav"),
  boutique_slide: () => require("./audio/effects/boutique_slide.wav"),
  boutique_special: () => require("./audio/effects/boutique_special.wav"),
  boutique_start: () => require("./audio/effects/boutique_start.wav"),
  boutique_win: () => require("./audio/effects/boutique_win.wav"),
  kite_gain: () => require("./audio/effects/kite_gain.wav"),
  kite_idle0: () => require("./audio/effects/kite_idle0.wav"),
  kite_idle1: () => require("./audio/effects/kite_idle1.wav"),
  kite_idle2: () => require("./audio/effects/kite_idle2.wav"),
  kite_loss: () => require("./audio/effects/kite_loss.wav"),
  kite_miss: () => require("./audio/effects/kite_miss.wav"),
  kite_move: () => require("./audio/effects/kite_move.wav"),
  kite_slide: () => require("./audio/effects/kite_slide.wav"),
  kite_special: () => require("./audio/effects/kite_special.wav"),
  kite_start: () => require("./audio/effects/kite_start.wav"),
  kite_win: () => require("./audio/effects/kite_win.wav"),
  main_gain: () => require("./audio/effects/main_gain.wav"),
  main_idle0: () => require("./audio/effects/main_idle0.wav"),
  main_idle1: () => require("./audio/effects/main_idle1.wav"),
  main_idle2: () => require("./audio/effects/main_idle2.wav"),
  main_loss: () => require("./audio/effects/main_loss.wav"),
  main_move: () => require("./audio/effects/main_move.wav"),
  main_special: () => require("./audio/effects/main_special.wav"),
  main_win: () => require("./audio/effects/main_win.wav"),
  mistakes_gain: () => require("./audio/effects/mistakes_gain.wav"),
  mistakes_idle0: () => require("./audio/effects/mistakes_idle0.wav"),
  mistakes_idle1: () => require("./audio/effects/mistakes_idle1.wav"),
  mistakes_idle2: () => require("./audio/effects/mistakes_idle2.wav"),
  mistakes_loss: () => require("./audio/effects/mistakes_loss.wav"),
  mistakes_move: () => require("./audio/effects/mistakes_move.wav"),
  mistakes_special: () => require("./audio/effects/mistakes_special.wav"),
  mistakes_win: () => require("./audio/effects/mistakes_win.wav"),
  skill_gain: () => require("./audio/effects/skill_gain.wav"),
  skill_idle0: () => require("./audio/effects/skill_idle0.wav"),
  skill_idle1: () => require("./audio/effects/skill_idle1.wav"),
  skill_idle2: () => require("./audio/effects/skill_idle2.wav"),
  skill_loss: () => require("./audio/effects/skill_loss.wav"),
  skill_move: () => require("./audio/effects/skill_move.wav"),
  skill_special: () => require("./audio/effects/skill_special.wav"),
  skill_win: () => require("./audio/effects/skill_win.wav"),
  snake_gain: () => require("./audio/effects/snake_gain.wav"),
  snake_idle0: () => require("./audio/effects/snake_idle0.wav"),
  snake_idle1: () => require("./audio/effects/snake_idle1.wav"),
  snake_idle2: () => require("./audio/effects/snake_idle2.wav"),
  snake_miss: () => require("./audio/effects/snake_miss.wav"),
  snake_move: () => require("./audio/effects/snake_move.wav"),
  snake_slide: () => require("./audio/effects/snake_slide.wav"),
  snake_special: () => require("./audio/effects/snake_special.wav"),
  snake_start: () => require("./audio/effects/snake_start.wav"),
  snake_win: () => require("./audio/effects/snake_win.wav"),
  tower_gain: () => require("./audio/effects/tower_gain.wav"),
  tower_idle0: () => require("./audio/effects/tower_idle0.wav"),
  tower_idle1: () => require("./audio/effects/tower_idle1.wav"),
  tower_idle2: () => require("./audio/effects/tower_idle2.wav"),
  tower_loss: () => require("./audio/effects/tower_loss.wav"),
  tower_miss: () => require("./audio/effects/tower_miss.wav"),
  tower_move: () => require("./audio/effects/tower_move.wav"),
  tower_slide: () => require("./audio/effects/tower_slide.wav"),
  tower_special: () => require("./audio/effects/tower_special.wav"),
  tower_start: () => require("./audio/effects/tower_start.wav"),
  tower_win: () => require("./audio/effects/tower_win.wav"),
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
  expiry = setTimeout(stopEffects, 1900);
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
      const volume = name.includes("_idle")
        ? reader
          ? 0.055
          : 0.32
        : reader
          ? 0.15
          : 0.48;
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
