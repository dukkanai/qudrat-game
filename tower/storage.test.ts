import AsyncStorage from "@react-native-async-storage/async-storage";
import { startTower, towerQuestion, towerStep } from "./game";
import { afterTowerWrite, readTower, towerKey, writeTower } from "./storage";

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
  await writeTower(moved);
  const saved = (await readTower())!;
  expect(saved).toEqual(moved);
  const placed = towerStep(saved, "place");
  await writeTower(placed);
  await writeTower(placed);
  expect(await readTower()).toEqual(placed);
  expect(await readTower()).toMatchObject({
    best: 1,
    blocks: [{ x: 10, mass: 1 }],
  });
  expect(await AsyncStorage.getAllKeys()).toEqual([towerKey]);
});

test("فشل الكتابة يصل إلى المستدعي وتبقى الإجابة نفسها قابلة لإعادة الحفظ", async () => {
  const t = startTower();
  await writeTower(t);
  const next = towerStep(t, { choice: (towerQuestion(t)!.answer + 1) % 4 });
  jest
    .mocked(AsyncStorage.setItem)
    .mockRejectedValueOnce(new Error("تعذّر الحفظ"));
  await expect(writeTower(next)).rejects.toThrow("تعذّر الحفظ");
  expect(await readTower()).toEqual(t);
  await writeTower(next);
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
  set.mockImplementationOnce(async (key, value) => {
    await gate;
    await store(key, value);
  });
  const first = writeTower(t);
  const second = writeTower(next);
  const returning = readTower();
  const pending = afterTowerWrite();
  await Promise.resolve();
  expect(set).toHaveBeenCalledTimes(1);
  expect(AsyncStorage.getItem).not.toHaveBeenCalled();
  release();
  await pending;
  expect(set).toHaveBeenCalledTimes(2);
  await Promise.all([first, second]);
  expect(await returning).toEqual(next);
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
