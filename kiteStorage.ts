import AsyncStorage from "@react-native-async-storage/async-storage";
import type { State } from "./engine";
import { type Kite, startKite, restoreKite } from "./kiteEngine";
export const kiteKey = "kite-v1";

export async function writeKite(k: Kite) {
  if (k.phase === "blocked") throw new Error("تعذّر حفظ خيط الريح");
  await AsyncStorage.setItem(kiteKey, JSON.stringify(k));
}
export async function readKite(s: State) {
  const raw = await AsyncStorage.getItem(kiteKey);
  if (raw !== null) return restoreKite(raw, s);
  const k = startKite();
  await writeKite(k);
  return k;
}
