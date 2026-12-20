import AsyncStorage from "@react-native-async-storage/async-storage";
import { restoreTower, type Tower } from "./game";

export const towerKey = "balance-tower-v1";

// The caller receives the original rejection. Later reads, retries and the
// settings reset only wait for the pending write to settle.
let settled = Promise.resolve();
export function afterTowerWrite() {
  return settled;
}

export function writeTower(t: Tower): Promise<void> {
  const snapshot = JSON.stringify(t);
  const task = settled.then(() => AsyncStorage.setItem(towerKey, snapshot));
  settled = task.catch(() => undefined);
  return task;
}

export async function readTower(): Promise<Tower | null> {
  await settled;
  const raw = await AsyncStorage.getItem(towerKey);
  return raw === null ? null : restoreTower(JSON.parse(raw));
}
