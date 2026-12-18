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
