import AsyncStorage from "@react-native-async-storage/async-storage";
import { initial, restore, State } from "./engine";
export const key = "solo-v1";
export async function read() {
  const raw = await AsyncStorage.getItem(key);
  return raw === null ? initial() : restore(raw);
}
export function write(s: State) {
  return AsyncStorage.setItem(key, JSON.stringify(s));
}

// Preserve scored attempts, mistakes and records; only an unfinished main
// round expires on leaving play or crossing a process boundary.
export function withoutMain(s: State): State {
  return s.game?.mode === "main" && !s.game.done ? { ...s, game: null } : s;
}
export async function readAtLaunch() {
  const snapshot = await read();
  const progress = withoutMain(snapshot);
  if (progress !== snapshot) await write(progress);
  return progress;
}
