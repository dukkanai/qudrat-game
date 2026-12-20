import AsyncStorage from "@react-native-async-storage/async-storage";
import { bank, initial, start } from "./engine";
import {
  kiteStep,
  startKite,
  remaining,
  availableLevels,
  kiteQuestion,
  restoreKite,
  canPeek,
  boosted,
  type Move,
  type Wind,
  type Kite,
  type KiteAction,
} from "./kiteEngine";
import { readKite, writeKite, kiteKey } from "./kiteStorage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const solo = initial();
for (const level of [1, 2, 3]) {
  const q = bank.find((q) => q.level === level)!;
  solo.history[q.id] = { attempts: 1, correct: 0, firstSuccess: 0 };
}
const deck: Wind[] = ["up", "up", "down", "up", "down"];
function step(k: Kite, ...actions: KiteAction[]) {
  for (const a of actions) {
    k = kiteStep(k, a, solo);
    expect(restoreKite(JSON.stringify(k), solo)).toEqual(k);
  }
  return k;
}
const offer = step(startKite(deck), "release", "release");
function solve(level: number, correct = true) {
  const k = step(offer, { level });
  const answer = kiteQuestion(k)!.answer;
  return step(k, { choice: correct ? answer : (answer + 1) % 4 });
}

test("تعداد موضعي الهابطتين ووقف الطيران عند بلوغ الراية", () => {
  const strategies: ((h: number) => Move)[] = [
    () => "tighten",
    () => "release",
    (h) => (h < 10 ? "release" : "tighten"),
  ];
  const wins = [0, 0, 0];
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 5; j++) {
      const winds: Wind[] = deck.map((_, n) =>
        n === i || n === j ? "down" : "up",
      );
      strategies.forEach((policy, n) => {
        let k = startKite(winds);
        for (let turn = 0; turn < 5 && k.phase === "play"; turn++) {
          k = kiteStep(k, policy(k.height), initial());
          expect(k.height).toBeGreaterThanOrEqual(0);
          expect(restoreKite(JSON.stringify(k), initial())).toEqual(k);
        }
        if (k.phase === "won") wins[n]++;
        expect(kiteStep(k, "release", solo)).toBe(k);
        if (!n) expect(k.height).toBe(9);
      });
    }
  expect(wins).toEqual([0, 3, 6]);
});
test("لا كشف لأول مرة ولا تغيير لتقدّم المئة", () => {
  const empty = initial();
  empty.history[bank[0].id] = { attempts: 0, correct: 0, firstSuccess: 0 };
  const first = step(startKite(deck), "release");
  expect(kiteStep(first, "release", empty).phase).toBe("play");
  expect(availableLevels(offer, solo)).toEqual([1, 2, 3]);
  const before = JSON.stringify(solo);
  const question = step(offer, { level: 2 });
  expect(restoreKite(JSON.stringify(question), empty).phase).toBe("play");
  const active = start(solo);
  expect(kiteStep(first, "release", active).phase).toBe("play");
  const blocked = restoreKite(JSON.stringify(question), active);
  expect(blocked.phase).toBe("blocked");
  expect(kiteQuestion(blocked)).toBeNull();
  expect(kiteStep(blocked, "skip", active).phase).toBe("play");
  expect(JSON.stringify(solo)).toBe(before);
});
test("الخطأ لا يستهلك هبّة والإجابة لا تتكرر", () => {
  const wrong = solve(3, false);
  expect(step(wrong, { choice: kiteQuestion(wrong)!.answer })).toBe(wrong);
  expect(step(wrong, "continue", "toggle", "peek")).toMatchObject({
    height: 10,
    preview: "none",
    shield: "none",
    phase: "play",
    winds: deck,
  });
});
test("المعاينة مرة عند وجود نوعين والرقم المعزز مستقل", () => {
  const k = step(solve(1), "continue", "toggle", "peek");
  expect(k.preview).toBe("shown");
  expect(k.shield).toBe("none");
  expect(canPeek(k)).toBe(false);
  const won = step(k, "tighten", "tighten");
  expect(won).toMatchObject({
    phase: "won",
    best: null,
    boostedBest: 4,
    winds: deck,
  });
  const practice = step(
    won,
    "replay",
    "release",
    "release",
    "tighten",
    "tighten",
  );
  expect(practice).toMatchObject({
    phase: "won",
    practice: true,
    best: null,
    boostedBest: 4,
    winds: deck,
  });
  expect(step(practice, "new")).toMatchObject({
    height: 0,
    practice: false,
    best: null,
    boostedBest: 4,
  });
  const last = step(solve(1), "continue", "release", "release");
  expect(remaining(last)).toEqual({ up: 0, down: 1 });
  expect(step(last, "peek")).toBe(last);
});
test("الواقي اختياري ويبقى مسلحا عند الشد والصعود", () => {
  const k = step(solve(2), "continue", "peek", "toggle");
  expect(k.preview).toBe("none");
  expect(step(k, "toggle", "release").height).toBe(6);
  expect(step(k, "tighten", "release")).toMatchObject({
    shield: "armed",
    best: 4,
  });
  expect(step(k, "release", "release", "release")).toMatchObject({
    height: 9,
    shield: "used",
    phase: "lost",
  });
  const both = step(solve(3), "continue", "toggle", "peek", "release");
  expect(both).toMatchObject({
    height: 8,
    last: { from: 10, protected: true },
    preview: "used",
    shield: "used",
  });
  expect(boosted(both)).toBe(true);
  expect(step(both, "release", "tighten").boostedBest).toBe(5);
  expect(step(offer, "skip", "release", "release", "tighten").best).toBe(5);
});
test("رفض الحالات المستحيلة والحفظ التالف دون إعادة الخلط أو استبدال السجل", async () => {
  const k = step(solve(3), "continue", "toggle", "peek");
  for (const patch of [
    { winds: [] },
    { moves: ["release"] },
    { height: 15 },
    { choice: 4 },
    { version: -1 },
    { best: 2 },
    { protectedAt: 0 },
    { peekAt: 1 },
    { phase: "won" },
  ]) {
    expect(() =>
      restoreKite(JSON.stringify({ ...k, ...patch }), solo),
    ).toThrow();
  }
  await AsyncStorage.clear();
  const first = await readKite(solo);
  expect(await readKite(solo)).toEqual(first);
  await writeKite(k);
  expect(await readKite(solo)).toEqual(k);
  expect(await AsyncStorage.getAllKeys()).toEqual([kiteKey]);
  await AsyncStorage.setItem(kiteKey, "{");
  await expect(readKite(solo)).rejects.toThrow();
  expect(await AsyncStorage.getItem(kiteKey)).toBe("{");
});
test("حجب الشرح أثناء تدريب المهارة يحتفظ بالميزات عند استئناف الطيران", () => {
  const s = start(solo, 19);
  const solved = solve(3);
  const hidden = restoreKite(JSON.stringify(solved), s);
  expect(hidden.phase).toBe("blocked");
  expect(kiteQuestion(hidden)).toBeNull();
  const resumed = kiteStep(hidden, "skip", s);
  expect(resumed).toMatchObject({
    phase: "play",
    preview: "ready",
    shield: "ready",
  });
  expect(restoreKite(JSON.stringify(resumed), initial())).toEqual(resumed);
  expect(restoreKite(JSON.stringify(solved), initial())).toEqual(solved);
});

test("بعد هبّتين هابطتين لا نعد بمكافأة غير قابلة للاستخدام ونستعيد البطاقة القديمة", () => {
  const flight = step(
    startKite(["down", "down", "up", "up", "up"]),
    "tighten",
    "tighten",
  );
  expect(flight).toMatchObject({ phase: "play", height: 6 });
  const old = { ...flight, phase: "offer" };
  const restored = restoreKite(JSON.stringify(old), solo);
  expect(restored).toEqual(old);
  const question = step(restored, { level: 1 });
  const finished = step(
    question,
    { choice: kiteQuestion(question)!.answer },
    "continue",
    "release",
    "release",
  );
  expect(finished).toMatchObject({
    phase: "won",
    height: 16,
    best: 4,
    boostedBest: null,
  });
});
