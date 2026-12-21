import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import { AppState } from "react-native";
import { playEffect, stopEffects, type Effect } from "./effects";

export type Room =
  "main" | "mistakes" | "skill" | "kite" | "tower" | "snake" | "boutique";
export type Gesture =
  "start" | "gain" | "miss" | "move" | "slide" | "special" | "win" | "loss";
export type Level = 0 | 1 | 2;
export type Channel = { enabled: boolean; allowed: () => boolean };
export const SceneContext = createContext<Channel>({
  enabled: false,
  allowed: () => false,
});

// A room owns one transient player. Waiting is a pair of finite, irregular
// swells. No loop, deadline or consumption of the game's random sequence.
export function useScene(
  room: Room,
  intensity: Level | null,
  channel?: Channel,
) {
  const inherited = useContext(SceneContext);
  const bus = channel ?? inherited;
  const live = useRef(false);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const depth = useRef(intensity);
  const idle = useRef(false);
  const count = useRef(0);
  const cancel = useCallback(() => {
    clearTimeout(pending.current);
    if (idle.current) {
      idle.current = false;
      stopEffects();
    }
  }, []);
  const arm = useCallback(() => {
    cancel();
    if (!bus.enabled || !live.current || depth.current === null) return;
    const level = depth.current;
    const delay = 5700 + ((++count.current * 1489) % 2909) - 650 * level;
    const air = (second: boolean) => {
      if (!live.current || !bus.allowed() || depth.current !== level) return;
      idle.current = true;
      const next: Level = level === 1 ? 2 : 1;
      playEffect(`${room}_idle${second ? next : level}`);
      if (!second) pending.current = setTimeout(() => air(true), delay + 4280);
    };
    pending.current = setTimeout(() => air(false), delay);
  }, [bus, room, cancel]);
  useLayoutEffect(() => {
    live.current = true;
    const life = AppState.addEventListener("change", (state) => {
      if (state === "active") arm();
      else cancel();
    });
    return () => {
      live.current = false;
      life.remove();
      cancel();
      stopEffects();
    };
  }, [arm, cancel]);
  useLayoutEffect(() => {
    depth.current = intensity;
    arm();
  }, [arm, intensity]);
  return useCallback(
    (event: Gesture) => {
      if (!live.current || !bus.allowed()) return;
      arm();
      playEffect(`${room}_${event}` as Effect);
    },
    [room, bus, arm],
  );
}
