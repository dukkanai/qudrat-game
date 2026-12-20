import AsyncStorage from "@react-native-async-storage/async-storage";
import { links, restoreSnake, side, type Snake } from "./snakeEngine";

// Pin this layout to v1. A future board must migrate the route explicitly.
export const snakeKey = "snakes-v1";
const layout = JSON.stringify({ side, links });

// A slow write can outlive the screen after a storage warning. Re-entry
// and an explicit reset must wait for that write, never race it.
let settled = Promise.resolve();
export function afterSnakeWrite() {
  return settled;
}
export async function readSnake(): Promise<Snake | null> {
  await settled;
  const raw = await AsyncStorage.getItem(snakeKey);
  if (raw === null) return null;
  const snapshot = JSON.parse(raw);
  const state = snapshot?.layout === layout && restoreSnake(snapshot.state);
  if (!state) throw new Error("تعذّر التحقق من اللوحة المحفوظة");
  return state;
}
export async function writeSnake(state: Snake) {
  const write = settled.then(() =>
    AsyncStorage.setItem(snakeKey, JSON.stringify({ layout, state })),
  );
  settled = write.catch(() => {});
  return write;
}
