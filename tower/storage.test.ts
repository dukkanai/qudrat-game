import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { startTower, towerQuestion, towerStep } from "./game";
import {
  afterTowerWrite,
  readTower,
  TowerChanged,
  towerKey,
  writeTower,
} from "./storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test("الحفظ مستقل ويستعيد الموضع قبل التثبيت والارتفاع بعده دون مضاعفة", async () => {
  expect(await readTower()).toBeNull();
  const t = startTower();
  const open = towerStep(t, { choice: towerQuestion(t)!.answer });
  const moved = towerStep(open, { x: 10 });
  await writeTower(moved, null);
  const saved = (await readTower())!;
  expect(saved).toEqual(moved);
  const placed = towerStep(saved, "place");
  await writeTower(placed, moved);
  await writeTower(placed, moved);
  expect(await readTower()).toEqual(placed);
  expect(await readTower()).toMatchObject({
    best: 1,
    blocks: [{ x: 10, mass: 1 }],
  });
  expect(await AsyncStorage.getAllKeys()).toEqual([towerKey]);
});

test("فشل الكتابة يصل إلى المستدعي وتبقى الإجابة نفسها قابلة لإعادة الحفظ", async () => {
  const t = startTower();
  await writeTower(t, null);
  const next = towerStep(t, { choice: (towerQuestion(t)!.answer + 1) % 4 });
  jest
    .mocked(AsyncStorage.setItem)
    .mockRejectedValueOnce(new Error("تعذّر الحفظ"));
  await expect(writeTower(next, t)).rejects.toThrow("تعذّر الحفظ");
  expect(await readTower()).toEqual(t);
  await writeTower(next, t);
  expect(await readTower()).toEqual(next);
});

test("بطء الكتابة لا يعكس ترتيب الحركات والعودة تنتظر آخر كتابة", async () => {
  const t = startTower();
  const next = towerStep(t, { choice: towerQuestion(t)!.answer });
  const set = jest.mocked(AsyncStorage.setItem);
  const store = set.getMockImplementation()!;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writing!: () => void;
  const started = new Promise<void>((resolve) => {
    writing = resolve;
  });
  set.mockImplementationOnce(async (key, value) => {
    writing();
    await gate;
    await store(key, value);
  });
  const first = writeTower(t, null);
  const second = writeTower(next, t);
  const returning = readTower();
  const pending = afterTowerWrite();
  await started;
  expect(set).toHaveBeenCalledTimes(1);
  // Only the first writer has checked its input snapshot at this point.
  expect(AsyncStorage.getItem).toHaveBeenCalledTimes(1);
  release();
  await pending;
  expect(set).toHaveBeenCalledTimes(2);
  await Promise.all([first, second]);
  expect(await returning).toEqual(next);
});

test("لا يستبدل تبويب قديم أفضل ارتفاع ولا يعيد جولة مُسحت", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "web");
  try {
    const first = startTower();
    const answer = towerQuestion(first)!.answer;
    const open = towerStep(first, { choice: answer });
    const stale = towerStep(first, { choice: (answer + 1) % 4 });
    const placed = towerStep(open, "place");
    await writeTower(first, null);
    await writeTower(open, first);
    await writeTower(placed, open);
    await expect(writeTower(stale, first)).rejects.toBeInstanceOf(TowerChanged);
    await expect(writeTower(startTower(), null)).rejects.toBeInstanceOf(
      TowerChanged,
    );
    expect(await readTower()).toEqual(placed);
    await AsyncStorage.removeItem(towerKey);
    await expect(writeTower(placed, open)).rejects.toBeInstanceOf(TowerChanged);
    expect(await readTower()).toBeNull();
  } finally {
    platform.restore();
  }
});

test("عند فساد الحفظ لا يُستبدل البرج ولا تبدأ جولة تلقائيًا", async () => {
  for (const raw of [
    "{",
    "null",
    JSON.stringify({ ...startTower(), best: -1 }),
  ]) {
    await AsyncStorage.setItem(towerKey, raw);
    await expect(readTower()).rejects.toThrow();
    expect(await AsyncStorage.getItem(towerKey)).toBe(raw);
  }
});
