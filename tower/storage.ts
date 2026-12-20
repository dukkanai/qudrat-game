import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { restoreTower, type Tower } from "./game";

import {
  claimRevision,
  observeRevision,
  sharedRevisions,
  TowerChanged,
} from "./revision";
export { TowerChanged } from "./revision";

export const towerKey = "balance-tower-v1";

// The in-memory queue is shared by screens, but each browser tab has its own.
// Serialize the check and write with other tabs and with a confirmed reset.
export async function withTowerLock<T>(
  task: () => Promise<T>,
  mode: "reset" | "read" | "write" = "reset",
): Promise<T> {
  if (
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    navigator.locks
  )
    // Reset must wait for a pending write. A move from another tab must not
    // queue up behind it and commit the older tab's view of local storage.
    return navigator.locks.request(
      towerKey,
      { ifAvailable: mode === "write" },
      (lock) => {
        if (!lock) throw new TowerChanged();
        return task();
      },
    );
  return task();
}

// The caller receives the original rejection. Later reads, retries and the
// settings reset only wait for the pending write to settle.
let settled = Promise.resolve();
export function afterTowerWrite() {
  return settled;
}

export function writeTower(t: Tower, previous: Tower | null): Promise<void> {
  const snapshot = JSON.stringify(t);
  const expected = previous && JSON.stringify(previous);
  const task = settled.then(() =>
    withTowerLock(async () => {
      const raw = await AsyncStorage.getItem(towerKey);
      // The device may have finished the previous write but lost its acknowledgement.
      if (raw === snapshot) return observeRevision(t);
      if (raw !== expected) {
        // Older saves can have a different key order. Compare validated states.
        if (
          !raw ||
          !expected ||
          JSON.stringify(restoreTower(JSON.parse(raw))) !== expected
        )
          throw new TowerChanged();
      }
      await claimRevision(previous, t);
      await AsyncStorage.setItem(towerKey, snapshot);
    }, "write"),
  );
  settled = task.catch(() => undefined);
  return task;
}

export async function readTower(): Promise<Tower | null> {
  await settled;
  const load = async () => {
    const raw = await AsyncStorage.getItem(towerKey);
    if (raw === null) return null;
    const t = restoreTower(JSON.parse(raw));
    await observeRevision(t);
    return t;
  };
  return sharedRevisions() ? withTowerLock(load, "read") : load();
}
