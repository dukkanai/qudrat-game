import AsyncStorage from "@react-native-async-storage/async-storage";
import { initialBoutique, restoreBoutique, type Boutique } from "./model";

export const boutiqueKey = "boutique-v1";
let settled = Promise.resolve();
export function afterBoutiqueWrite() {
  return settled;
}
export async function readBoutique(): Promise<Boutique> {
  await settled;
  const raw = await AsyncStorage.getItem(boutiqueKey);
  return raw === null ? initialBoutique() : restoreBoutique(JSON.parse(raw));
}
export function writeBoutique(state: Boutique) {
  const payload = JSON.stringify(state);
  const task = settled.then(() => AsyncStorage.setItem(boutiqueKey, payload));
  settled = task.catch(() => {});
  return task;
}
