import type { AudioPlayer } from "expo-audio";
import { Platform } from "react-native";
import { mix } from "./mix";
import type { Drive } from "./types";

let warned = false;
function unavailable() {
  if (!warned && __DEV__) console.warn("تعذّر تشغيل صوت السيارة.");
  warned = true;
}

type Loop = { player: AudioPlayer; volume: number; rate: number };
function drive(channel: Loop, volume: number, rate: number, tick: number) {
  // 45 ms time constant at the 60 Hz simulation rate.
  const alpha = 0.31;
  const nextVolume =
    volume === 0 ? 0 : channel.volume + alpha * (volume - channel.volume);
  const nextRate = channel.rate
    ? channel.rate + alpha * (rate - channel.rate)
    : rate;
  if (
    Math.abs(nextVolume - channel.volume) > 0.001 ||
    (nextVolume === 0 && channel.volume)
  ) {
    channel.player.volume = channel.volume = nextVolume;
  }
  // iOS restarts AVPlayer at normal speed on a loop boundary.
  if (
    (Platform.OS === "ios" && tick % 3 === 0) ||
    Math.abs(nextRate - channel.rate) > 0.002
  ) {
    channel.player.setPlaybackRate(nextRate);
    channel.rate = nextRate;
  }
}

export function createMotor() {
  const players: AudioPlayer[] = [];
  let stopped = false;
  let apply: ((s: Drive) => void) | undefined;
  const timeout = setTimeout(fail, 1900);
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    apply = undefined;
    for (const p of players) {
      // SDK 55 separates player registry removal from shared-object release.
      for (const action of ["pause", "remove", "release"] as const) {
        try {
          p[action]();
        } catch {
          unavailable();
        }
      }
    }
    players.length = 0;
  }
  function fail() {
    if (!stopped) {
      stop();
      unavailable();
    }
  }
  async function setup() {
    const audio: typeof import("expo-audio") = require("expo-audio");
    await audio
      .setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: false,
        interruptionMode: "mixWithOthers",
        shouldPlayInBackground: false,
      })
      .catch((error: unknown) => {
        // Android SDK 55 assigns mixWithOthers before the blocked routing call.
        if (
          Platform.OS !== "android" ||
          !/MODIFY_AUDIO_SETTINGS|setSpeakerphoneOn|setMode\b/i.test(
            String(error),
          )
        )
          throw error;
      });
    if (stopped) return;
    const gain = 0.48;
    function open(source: number, loop = true): Loop {
      const player = audio.createAudioPlayer(source);
      players.push(player);
      player.volume = 0;
      player.loop = loop;
      player.shouldCorrectPitch = false;
      return { player, volume: 0, rate: 0 };
    }
    const low = open(require("../audio/effects/dune_low.wav"));
    const high = open(require("../audio/effects/dune_high.wav"));
    const sand = open(require("../audio/effects/dune_sand.wav"));
    const hit = open(require("../audio/effects/dune_land.wav"), false).player;
    let started = false,
      lastHit = -Infinity,
      tick = -1;
    clearTimeout(timeout);
    apply = (s) => {
      if (s.tick <= tick) return;
      tick = s.tick;
      const m = mix(s);
      drive(low, gain * m.low, m.lowRate, tick);
      drive(high, gain * m.high, m.highRate, tick);
      drive(sand, gain * m.sand, m.sandRate, tick);
      if (!started) {
        low.player.play();
        high.player.play();
        sand.player.play();
        started = true;
      }
      if (m.land > 0 && tick - lastHit >= 10) {
        const first = lastHit === -Infinity;
        const event = (lastHit = tick);
        hit.volume = m.land * gain;
        if (first) hit.play();
        else
          void hit
            .seekTo(0)
            .then(() => {
              if (!stopped && event === lastHit && tick - event < 8) hit.play();
            })
            .catch(fail);
      }
    };
  }
  void setup().catch(fail);
  return {
    update(s: Drive) {
      try {
        apply?.(s);
      } catch {
        fail();
      }
    },
    stop,
  };
}
