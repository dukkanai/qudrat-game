import { Platform } from "react-native";
import type { Tower } from "./game";

export class TowerChanged extends Error {}

// localStorage can lag in another tab even after a Web Lock is released.
// Compare and advance one opaque revision in an IndexedDB transaction. It
// contains no game data. Each loaded instance remembers its own revision.
const seen = new WeakMap<Tower, string | undefined>();
const storeName = "revision";

function transaction(action: "read" | "claim" | "clear", expected?: string) {
  return new Promise<string | undefined>((resolve, reject) => {
    const open = indexedDB.open("balance-tower-v1", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(
        storeName,
        action === "read" ? "readonly" : "readwrite",
      );
      db.close();
      let revision: string | undefined;
      let conflict = false;
      tx.oncomplete = () => resolve(revision);
      tx.onabort = () => reject(conflict ? new TowerChanged() : tx.error);
      const store = tx.objectStore(storeName);
      if (action === "clear") {
        store.delete("current");
        return;
      }
      const request = store.get("current");
      request.onsuccess = () => {
        revision = request.result;
        if (action === "read") return;
        if (revision !== expected) {
          conflict = true;
          tx.abort();
          return;
        }
        revision = crypto.getRandomValues(new Uint32Array(4)).join("-");
        store.put(revision, "current");
      };
    };
  });
}

export function sharedRevisions() {
  return Platform.OS === "web" && typeof indexedDB !== "undefined";
}

export async function observeRevision(t: Tower) {
  if (sharedRevisions()) seen.set(t, await transaction("read"));
}

export async function claimRevision(previous: Tower | null, next: Tower) {
  if (!sharedRevisions()) return;
  // A new game can replace an orphaned revision if no saved tower exists.
  const expected = previous ? seen.get(previous) : await transaction("read");
  const revision = await transaction("claim", expected);
  // A failed storage write can be retried from this screen with the same input.
  if (previous) seen.set(previous, revision);
  seen.set(next, revision);
}

export async function clearRevision() {
  if (sharedRevisions()) await transaction("clear");
}
