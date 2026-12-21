import { writtenStep } from "./reading";
import React from "react";
import {
  act,
  fireEvent,
  renderAsync,
  screen,
} from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { registerRootComponent } from "expo";
import "./index";
import { playEffect } from "./effects";
jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
jest.mock("./effects", () => ({
  playEffect: jest.fn(),
  stopEffects: jest.fn(),
}));
const App = jest.mocked(registerRootComponent).mock
  .calls[0][0] as React.ComponentType;
import { bank, current, initial, start, submit } from "./engine";
import { read, write } from "./storage";
import { alternative, speak } from "./reading";
import { skills } from "./Round";
import { strategy } from "./strategies";

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: require("react-native").View,
  SafeAreaProvider: require("react-native").View,
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
// Resolve lazy React Native exports during module loading, before timed interactions.
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  View,
} from "react-native";
void [AccessibilityInfo, Pressable, ScrollView, StatusBar, Text, View];

beforeEach(async () => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  jest
    .spyOn(AccessibilityInfo, "isScreenReaderEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
async function tick(ms = 650) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
async function pressOption(i: number) {
  const button = screen.getAllByRole("button")[i];
  await act(async () => {
    fireEvent.press(button);
  });
  expect(screen.queryByText("السؤال التالي")).toBeNull();
  expect(screen.queryByText("عرض النتيجة")).toBeNull();
}
const tap = async (text: string) => {
  const node = screen.getByText(text);
  await act(async () => {
    fireEvent.press(node);
  });
};
function arabic() {
  const scan = (v: any) => {
    if (typeof v === "string") {
      expect(v.normalize("NFKC")).not.toMatch(/[a-z0-9\p{Cf}_]/iu);
      return;
    }
    if (v?.props)
      for (const k of ["accessibilityLabel", "accessibilityHint"])
        scan(v.props[k]);
    if (v?.children) v.children.forEach(scan);
  };
  scan(screen.toJSON());
}
async function round() {
  await renderAsync(<App />);
  await tap("ابدأ جولة المئة");
  const state = await read();
  const q = current(state);
  const options = screen.getAllByRole("button").slice(0, 4);
  expect(options.map((x) => x.props.accessibilityLabel.split("،")[0])).toEqual([
    "ألف",
    "باء",
    "جيم",
    "دال",
  ]);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
  return { state, q, options };
}
test("مرور التركيز لا يعتمد والتنشيط المتعمد يعتمد مرة واحدة", async () => {
  const { state, q, options } = await round();
  for (const option of options) {
    fireEvent(option, "focus");
    fireEvent(option, "blur");
    expect(await read()).toEqual(state);
  }
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
  arabic();
  await act(async () => {
    fireEvent.press(options[q.answer]);
  });
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
  expect((await read()).game).toMatchObject({
    answers: [q.answer],
    choice: null,
    index: 1,
    score: 4,
    correct: 1,
  });
});
test.each([true, false])(
  "ضغط خيارين قبل اكتمال الكتابة وإعادة فتح التطبيق، الأول صحيح %s",
  async (hit) => {
    const { state, q, options } = await round();
    const wrong = (q.answer + 1) % 4;
    const first = hit ? q.answer : wrong;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const storage = jest.mocked(AsyncStorage.multiSet);
    const original = storage.getMockImplementation()!;
    storage.mockImplementationOnce(async (pairs) => {
      await barrier;
      await original(pairs);
    });
    // Both activations reach the same render before React commits the busy state.
    await act(async () => {
      fireEvent.press(options[first]);
      fireEvent.press(options[hit ? wrong : q.answer]);
    });
    try {
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
      expect(await read()).toEqual(state);
      expect(playEffect).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        release();
      });
    }
    const saved = await read();
    expect(saved.game).toMatchObject({
      answers: [first],
      choice: hit ? null : first,
      score: hit ? 4 : 0,
      correct: hit ? 1 : 0,
    });
    expect(saved.history[q.id].attempts).toBe(1);
    if (hit) {
      expect(
        screen.getByText("إجابة صحيحة!", { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(screen.queryByText("إجابة صحيحة!")).toBeNull();
      expect(
        screen.getByRole("button", { name: "كتم المؤثرات" }),
      ).toBeEnabled();
      expect(screen.queryByText(current(saved).prompt)).toBeNull();
    } else {
      expect(screen.getByText("انتهت الجولة")).toBeTruthy();
      expect(screen.getByText(writtenStep(q.explanations[first]))).toBeTruthy();
      expect(screen.getByText(writtenStep(strategy(q).worked))).toBeTruthy();
    }
    await screen.unmountAsync();
    await renderAsync(<App />);
    expect(screen.queryByText("متابعة جولة المئة")).toBeNull();
    if (hit) {
      const ended = { ...saved, game: null };
      expect(await read()).toEqual(ended);
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(3);
      await tap("ابدأ جولة المئة");
      const fresh = await read();
      expect(fresh.session).toBe(saved.session + 1);
      expect(fresh.history[q.id]).toEqual(saved.history[q.id]);
      expect(fresh.game).toMatchObject({
        index: 0,
        score: 0,
        answers: [],
        recordAtStart: 4,
      });
    } else {
      await tap("نتيجة جولة المئة");
      await tick();
      expect(screen.getByText(current(saved).prompt)).toBeTruthy();
      expect(screen.getByText(writtenStep(q.explanations[first]))).toBeTruthy();
      expect(await read()).toEqual(saved);
      expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
    }
    expect(playEffect).toHaveBeenCalledTimes(1);
    arabic();
  },
);
test("تحدّي الأخطاء مغلق ثم يقدّم خطأ الجولة أولًا ويخسر من أول خطأ", async () => {
  await renderAsync(<App />);
  const locked = screen.getByRole("button", { name: "تحدّي أخطائي" });
  expect(locked).toBeDisabled();
  fireEvent.press(locked);
  expect((await read()).session).toBe(0);
  await tap("ابدأ جولة المئة");
  const first = current(await read());
  await pressOption(first.answer);
  await tick();
  const q = current(await read());
  await pressOption((q.answer + 1) % 4);
  expect(screen.getByText("٤ من ١٠٠ نقطة")).toBeTruthy();
  await tick();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    "main_gain",
    "main_loss",
  ]);
  await tap("الرئيسية");
  await tap("تحدّي أخطائي");
  const review = await read();
  expect(review.game!.mode).toBe("mistakes");
  expect(new Set(review.game!.ids).size).toBe(15);
  expect(current(review).id).toBe(q.id);
  expect(screen.queryByText(writtenStep(q.explanations[q.answer]))).toBeNull();
  const wrong = (q.answer + 2) % 4;
  await pressOption(wrong);
  expect((await read()).errors).toContainEqual({ id: q.id, choice: wrong });
  expect(screen.getByText(writtenStep(q.explanations[wrong]))).toBeTruthy();
  await tick();
  await tap("أعد تحدّي أخطائي");
  for (let i = 0; i < 15; i++) {
    const state = await read();
    expect(state.game!.index).toBe(i);
    await pressOption(current(state).answer);
    await tick();
  }
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect((await read()).game!.score).toBe(100);
  await screen.unmountAsync();
  await renderAsync(<App />);
  expect(screen.queryByText(/هدفك التالي/)).toBeNull();
  expect((await read()).best).toBe(4);
  expect(screen.getByText("أفضل نتيجة في تحدّي أخطائي ١٠٠ من ١٠٠")).toBeTruthy();
  await tap("ابدأ جولة المئة");
  expect((await read()).game!.recordAtStart).toBe(4);
});
test("إعادة محاولة الحفظ تحتفظ بالإجابة", async () => {
  await renderAsync(<App />);
  await tap("العب على مهارة");
  await tap("ابدأ تدريب النسبة المئوية");
  const q = current(await read());
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("failure"));
  await act(async () => {
    fireEvent.press(screen.getAllByRole("button")[q.answer]);
  });
  arabic();
  await tap("إعادة المحاولة");
  expect((await read()).game!.correct).toBe(1);
  expect((await read()).game!.score).toBe(0);
});
test.each(
  bank.flatMap((q) =>
    [1, 2, 3].map((offset) => [q.id, (q.answer + offset) % 4, q] as const),
  ),
)("عرض السؤال والشرح والتصحيح بالعربية %s للاختيار %i", async (_, wrong, q) => {
  const s = start(initial(), q.lesson);
  s.game!.ids = [
    q.id,
    ...bank
      .filter((x) => x.lesson === q.lesson && x.id !== q.id)
      .slice(0, 4)
      .map((x) => x.id),
  ];
  s.history = { [q.id]: { attempts: 0, correct: 0, firstSuccess: 0 } };
  await write(s);
  await renderAsync(<App />);
  await tap("متابعة تدريب " + skills[q.lesson]);
  expect(screen.getByText(q.prompt)).toBeTruthy();
  if (q.visual) expect(screen.getByText(alternative(q))).toBeTruthy();
  expect(screen.getAllByRole("header")[0].props.accessibilityLabel).toBe(
    speak([q.prompt, q.format?.alt].filter(Boolean).join(" ")),
  );
  expect(screen.queryByText(writtenStep(strategy(q).worked))).toBeNull();
  const beforeHint = await read();
  await tap("اشرح لي");
  for (const step of strategy(q).hint.split("\n"))
    expect(screen.getByText(writtenStep(step)).props.accessibilityLabel).toBe(
      speak(step),
    );
  expect(screen.getByText("دورك الآن")).toBeTruthy();
  expect(screen.queryByText(writtenStep(q.explanations[wrong]))).toBeNull();
  expect(screen.queryByText(writtenStep(strategy(q).worked))).toBeNull();
  expect(await read()).toEqual({
    ...beforeHint,
    game: { ...beforeHint.game, assisted: true },
  });
  arabic();
  await pressOption(wrong);
  expect(screen.getByText("انتهت الجولة")).toBeTruthy();
  expect(screen.getByText(writtenStep(q.explanations[wrong]))).toBeTruthy();
  expect(screen.getByText(writtenStep(strategy(q).worked))).toBeTruthy();
  expect((await read()).game!.done).toBe(true);
  arabic();
});
test("يتطلب المسح تأكيدًا ويستمر بعد إعادة الفتح", async () => {
  await write(start(initial()));
  await renderAsync(<App />);
  await tap("إعدادات");
  await tap("مسح تقدّمي");
  expect((await read()).session).toBe(1);
  await tap("تأكيد حذف التقدّم");
  await screen.unmountAsync();
  await renderAsync(<App />);
  screen.getByText("ابدأ جولة المئة");
  expect(screen.queryByText("متابعة جولة المئة")).toBeNull();
  expect(await read()).toEqual(initial());
});
test("جولة كاملة عبر الواجهة وحفظ النتيجة", async () => {
  await renderAsync(<App />);
  await tap("ابدأ جولة المئة");
  for (let j = 0; j < 15; j++) {
    const q = current(await read());
    expect(
      screen.getByText(j < 5 ? "الإحماء" : j < 10 ? "التحدّي" : "الحسم"),
    ).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getAllByRole("button")[q.answer]);
    });
    expect(screen.queryByText("السؤال التالي")).toBeNull();
    if (j < 14)
      expect(
        screen.getByText("إجابة صحيحة!", { includeHiddenElements: true }),
      ).toBeTruthy();
    await tick();
  }
  expect(screen.getByText("١٠٠ من ١٠٠ نقطة")).toBeTruthy();
  expect((await read()).best).toBe(100);
  expect(screen.getByText(/بوابة ١٠٠.*رقم شخصي جديد/)).toBeTruthy();
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    ...Array.from({ length: 14 }, (_, i) =>
      (i + 1) % 5 === 0
        ? "main_special"
        : i % 2 === 0
          ? "main_gain"
          : "main_move",
    ),
    "main_win",
  ]);
  arabic();
});
test("كتم المؤثرات محفوظ ولا يمنع الفوز في خمسة أسئلة", async () => {
  await renderAsync(<App />);
  await tap("إعدادات");
  await tap("كتم المؤثرات");
  await screen.unmountAsync();
  await renderAsync(<App />);
  await tap("إعدادات");
  expect(screen.getByText("تشغيل المؤثرات")).toBeTruthy();
  await tap("ألعاب");
  await tap("العب على مهارة");
  await tap("ابدأ تدريب النسبة المئوية");
  for (let i = 0; i < 5; i++) {
    const q = current(await read());
    await pressOption(q.answer);
    await tick();
  }
  expect((await read()).game).toMatchObject({
    won: true,
    correct: 5,
    score: 0,
  });
  expect(screen.getByText("فزت بالجولة!")).toBeTruthy();
  expect(playEffect).not.toHaveBeenCalled();
});
test("قارئ الشاشة يقرأ السؤال وحده وتعمل المؤثرات", async () => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  const focus = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => {});
  const { q } = await round();
  await tick(32);
  focus.mockClear();
  await pressOption(q.answer);
  await tick();
  await tick(32);
  const next = current(await read());
  expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
  focus.mockClear();
  expect(screen.getAllByRole("header")[0].props.accessibilityLabel).toBe(
    speak([next.prompt, next.format?.alt].filter(Boolean).join(" ")),
  );
  expect(screen.getByText("رصيدك ٤ من ١٠٠")).toBeTruthy();
  expect(screen.getByText(next.prompt)).toBeTruthy();
  await pressOption((next.answer + 1) % 4);
  await tick();
  expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
  expect(screen.getAllByRole("header")[0].props.accessibilityLabel).toContain(
    "انتهت الجولة",
  );
  focus.mockClear();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual([
    "main_gain",
    "main_loss",
  ]);
});
test("الكتم أثناء عرض النتيجة يوقف الأثر دون تكراره", async () => {
  const { q } = await round();
  await pressOption((q.answer + 1) % 4);
  await tap("كتم المؤثرات");
  await tick();
  expect(jest.mocked(playEffect).mock.calls.flat()).toEqual(["main_loss"]);
});

test("تبدّل المشهد وإخفاء الخطوات وكسر الرقم عند إعادة المحاولة", async () => {
  const { q } = await round();
  const scene = () =>
    screen.UNSAFE_getByType(require("./Scenery").ThemeBackdrop).props.session;
  const firstScene = scene();
  await tap("اشرح لي");
  await tap("العودة للسؤال");
  expect(screen.queryByText("دورك الآن")).toBeNull();
  await tap("عرض الشرح مجددًا");
  await pressOption(q.answer);
  await tick();
  expect(screen.queryByText("دورك الآن")).toBeNull();
  expect(scene()).toBe(firstScene);
  expect((await read()).best).toBe(4);
  const second = current(await read());
  await pressOption((second.answer + 1) % 4);
  await tick();
  await screen.unmountAsync();
  await renderAsync(<App />);
  expect(screen.queryByText(/هدفك التالي/)).toBeNull();
  expect((await read()).best).toBe(4);
  await tap("ابدأ جولة المئة");
  expect(scene()).toBe(firstScene + 1);
  for (let i = 0; i < 2; i++) {
    await pressOption(current(await read()).answer);
    await tick();
  }
  expect(screen.getByText("تجاوزت رقمك السابق ٤")).toBeTruthy();
  expect((await read()).best).toBe(8);
  expect((await read()).game!.recordAtStart).toBe(4);
});
test("تفضيل تقليل الحركة محفوظ ويعلو عليه إعداد الجهاز", async () => {
  await renderAsync(<App />);
  await tap("إعدادات");
  await tap("تقليل الحركة");
  await screen.unmountAsync();
  await renderAsync(<App />);
  await tap("إعدادات");
  expect(screen.getByText("استعادة الحركة")).toBeTruthy();
  await tap("استعادة الحركة");
  await screen.unmountAsync();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await renderAsync(<App />);
  await tap("إعدادات");
  expect(
    screen.getByRole("button", { name: "تقليل الحركة مفعّل من الجهاز" }),
  ).toBeDisabled();
  expect(await read()).toEqual(initial());
});

test.each([true, false])(
  "إخفاء الشرح واستئناف التدريب ثم سؤال آخر من المهارة ذاتها بمساعدة ثانية %s",
  async (again) => {
    const seed = start(initial(), 18);
    seed.game!.ids = [
      "18-02",
      "18-03",
      ...bank
        .filter((q) => q.lesson === 18 && !["18-02", "18-03"].includes(q.id))
        .slice(0, 3)
        .map((q) => q.id),
    ];
    seed.history = { "18-02": { attempts: 0, correct: 0, firstSuccess: 0 } };
    await write(seed);
    await renderAsync(<App />);
    await tap("متابعة تدريب النسبة المئوية");
    await tap("اشرح لي");
    await tap("إخفاء الشرح");
    await screen.unmountAsync();
    await renderAsync(<App />);
    await tap("متابعة تدريب النسبة المئوية");
    expect(screen.getByText("عرض الشرح مجددًا")).toBeTruthy();
    expect(screen.queryByText("دورك الآن")).toBeNull();
    await pressOption(current(seed).answer);
    await tick();
    const after = await read();
    expect(after.game!.correct).toBe(1);
    expect(after.history["18-02"]).toMatchObject({
      attempts: 1,
      correct: 1,
      firstSuccess: 0,
    });
    const next = current(after);
    expect(next.lesson).toBe(current(seed).lesson);
    expect(next.id).toBe("18-03");
    expect(next.prompt).toContain("٦٥");
    expect(current(seed).prompt).toContain("٨٠");
    if (again) {
      await tap("اشرح لي");
      await tap("إخفاء الشرح");
    }
    await pressOption(next.answer);
    const saved = await read();
    expect(saved.game!.correct).toBe(2);
    expect(saved.history[next.id].firstSuccess).toBe(again ? 0 : seed.session);
  },
);

test("تعذر حفظ علامة الشرح يمنع كشفه حتى نجاح إعادة المحاولة", async () => {
  const { q, state } = await round();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("failure"));
  await tap("اشرح لي");
  expect(screen.queryByText("دورك الآن")).toBeNull();
  expect(await read()).toEqual(state);
  await tap("إعادة المحاولة");
  expect(screen.getByText("دورك الآن")).toBeTruthy();
  expect((await read()).game!.assisted).toBe(true);
  await tap("العودة للسؤال");
  await pressOption(q.answer);
  const saved = await read();
  expect(saved.game!.score).toBe(4);
  expect(saved.history[q.id].firstSuccess).toBe(0);
});
test("الرقم السابق ظاهر منفصلًا ولا تتغير المحاولات القديمة بالقراءة", async () => {
  const s = start(initial(), 19);
  const old = JSON.stringify({
    ...s,
    schema: 2,
    best: 54,
    game: { ...s.game, recordAtStart: 54, assisted: undefined },
    mistakesBest: undefined,
    previousBest: undefined,
  });
  await AsyncStorage.setItem("solo-v1", old);
  await renderAsync(<App />);
  expect(await AsyncStorage.getItem("solo-v1")).toBe(old);
  expect(screen.getByText(/رقم سابق مشترك ٥٤/)).toBeTruthy();
  expect(screen.queryByText(/أفضل نتيجة في جولة المئة/)).toBeNull();
  await tap("ابدأ جولة المئة");
  await tap("إنهاء اللعب والبدء من جديد");
  expect((await read()).game!.recordAtStart).toBe(0);
  await pressOption(current(await read()).answer);
  await screen.unmountAsync();
  await renderAsync(<App />);
  expect(screen.getByText(/رقم سابق مشترك ٥٤/)).toBeTruthy();
  expect(screen.queryByText(/هدفك التالي/)).toBeNull();
  expect((await read()).best).toBe(4);
});

test("تزامن طلب الشرح والإجابة لا يكشف الخطوات قبل حفظ المساعدة", async () => {
  const { q, state, options } = await round();
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const storage = jest.mocked(AsyncStorage.multiSet);
  const original = storage.getMockImplementation()!;
  storage.mockImplementationOnce(async (pairs) => {
    await wait;
    await original(pairs);
  });
  await act(async () => {
    fireEvent.press(screen.getByText("اشرح لي"));
    fireEvent.press(options[q.answer]);
  });
  try {
    expect(await read()).toEqual(state);
    expect(screen.queryByText("دورك الآن")).toBeNull();
    expect(playEffect).not.toHaveBeenCalled();
  } finally {
    await act(async () => release());
  }
  expect(screen.getByText("دورك الآن")).toBeTruthy();
  await tap("إخفاء الشرح");
  await pressOption(q.answer);
  const saved = await read();
  expect(saved.history[q.id]).toEqual({
    attempts: 1,
    correct: 1,
    firstSuccess: 0,
  });
  expect(saved.game!.score).toBe(4);
});

test("اختيار مهارة فرعية من الدرس الأول ثم مراجعة الخطأ في جولة المئة", async () => {
  await renderAsync(<App />);
  await tap("العب على مهارة");
  await tap("اختر مهارة للسؤال الأول من الدرس ١");
  await tap("القيمة المنزلية");
  const s = await read();
  expect(current(s).id).toBe("01-01");
  expect(new Set(s.game!.ids).size).toBe(5);
  const wrong = (current(s).answer + 1) % 4;
  await pressOption(wrong);
  await tick();
  expect((await read()).errors).toEqual([{ id: "01-01", choice: wrong }]);
  await tap("الرئيسية");
  await tap("تحدّي أخطائي");
  const review = await read();
  expect(review.game!.ids).toContain("01-01");
  expect(new Set(review.game!.ids).size).toBe(15);
});

test.each([30, 420, 600, 688])(
  "استئناف حفظ %i ثم تدريب جديد وخطأ ومراجعة من الواجهة",
  async (count) => {
    const old = start(initial(), 18, "18-01");
    old.game!.ids = bank.slice(0, 5).map((q) => q.id);
    old.versions = JSON.stringify(
      bank.slice(0, count).map((q) => [q.id, q.version]),
    );
    old.game!.assisted = true;
    await write(old);
    await renderAsync(<App />);
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
    await tap("متابعة تدريب النسبة المئوية");
    expect(screen.getByText(current(old).prompt)).toBeTruthy();
    await pressOption(current(old).answer);
    await tick();
    const resumed = await read();
    expect(resumed.history["18-01"]).toMatchObject({
      attempts: 1,
      correct: 1,
      firstSuccess: 0,
    });
    expect(current(resumed).id).toBe("18-02");
    await tap("الرئيسية");
    await tap("العب على مهارة");
    const focus =
      count === 688 ? bank[688] : bank.find((q) => q.id === "03-16")!;
    await tap(
      "اختر مهارة للسؤال الأول من الدرس " + (count === 688 ? "٣٤" : "٣"),
    );
    await tap(focus.skill!);
    await tap("إنهاء اللعب والبدء من جديد");
    const fresh = current(await read());
    expect(fresh.id).toBe(focus.id);
    expect(screen.getByText(fresh.prompt)).toBeTruthy();
    await pressOption((fresh.answer + 1) % 4);
    await tick();
    await tap("الرئيسية");
    await tap("تحدّي أخطائي");
    const review = await read();
    expect(current(review).id).toBe(fresh.id);
    expect(review.game!.ids).toHaveLength(15);
    expect(review.history["18-01"]).toEqual(resumed.history["18-01"]);
  },
);

test("تصل الجولة العادية إلى صيغة جديدة من نقطة دخول التطبيق", async () => {
  await renderAsync(<App />);
  let seed = 25;
  jest
    .spyOn(Math, "random")
    .mockImplementation(
      () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32,
    );
  await tap("ابدأ جولة المئة");
  let s = await read();
  const index = s.game!.ids.findIndex((id) =>
    bank.slice(600).some((q) => q.id === id),
  );
  expect(index).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < index; i++) {
    await pressOption(current(s).answer);
    await tick();
    s = await read();
  }
  expect(current(s).format).toBeDefined();
  expect(screen.getByText(current(s).prompt)).toBeTruthy();
});

test("بعد مشاهدة البنك السابق تظهر الإضافات في كل مستوى من الجولة العادية", async () => {
  let seen = initial();
  for (const q of bank.slice(0, 688)) {
    const active = start(seen, q.lesson, q.id);
    seen = submit(active, (q.answer + 1) % 4, q.id);
  }
  await write(seen);
  await renderAsync(<App />);
  await tap("ابدأ جولة المئة");
  const s = await read();
  const extra = new Map(bank.slice(688).map((q) => [q.id, q.level]));
  expect(s.game!.ids.map((id) => extra.get(id))).toEqual([
    1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3,
  ]);
  expect(screen.getByText(current(s).prompt)).toBeTruthy();
});

test("لمسة البدء المكررة لا تختار جوابًا ولا تُسجّل خطأ، ثم تكفي لمسة للإجابة", async () => {
  await renderAsync(<App />);
  const point = (pageY: number) => ({ nativeEvent: { pageX: 160, pageY } });
  await act(async () => {
    fireEvent.press(screen.getByText("ابدأ جولة المئة"), point(417));
  });
  const first = await read();
  const q = current(first);
  const buttons = screen.getAllByRole("button");
  await tick(175);
  await act(async () => {
    fireEvent.press(buttons[(q.answer + 1) % 4], point(422));
  });
  expect(await read()).toEqual(first);
  expect(playEffect).not.toHaveBeenCalled();
  await tick(230);
  await act(async () => {
    fireEvent.press(buttons[q.answer], point(417));
  });
  expect((await read()).game).toMatchObject({
    index: 1,
    score: 4,
    answers: [q.answer],
  });
});

test("تبدّل الشاشة لا يحجب تنشيطًا بعيدًا أو تنشيط قارئ الشاشة", async () => {
  await renderAsync(<App />);
  const press = async (label: string, pageY?: number) => {
    await act(async () => {
      fireEvent.press(
        screen.getByText(label),
        pageY ? { nativeEvent: { pageX: 160, pageY } } : undefined,
      );
    });
  };
  await press("ابدأ جولة المئة", 417);
  await press("اشرح لي", 515);
  expect((await read()).game?.assisted).toBe(true);
  await press("العودة للسؤال");
  expect(screen.queryByText("طريقة الحل")).toBeNull();
});

test("يظهر اسم تحدّي أخطائي عند الاستئناف أو الاستبدال وتحفظ النقاط", async () => {
  const s = start(initial());
  const q = current(s);
  await write(submit(s, (q.answer + 1) % 4, q.id));
  await renderAsync(<App />);
  expect(screen.queryByText(/أفضل نتيجة في تحدّي أخطائي/)).toBeNull();
  await tap("تحدّي أخطائي");
  await pressOption(q.answer);
  await tick();
  const progress = await read();
  await screen.unmountAsync();
  await renderAsync(<App />);
  expect(screen.getByText("متابعة تحدّي أخطائي")).toBeTruthy();
  await tap("ابدأ تحدّي أخطائي من جديد");
  expect(screen.getByText(/هل تريد إنهاء تحدّي أخطائي/)).toBeTruthy();
  await tap("متابعة تحدّي أخطائي");
  expect(screen.getByText(current(progress).prompt)).toBeTruthy();
  expect(await read()).toEqual(progress);
});

test("تكرار لمسة الشرح بعد التمرير لا يخرج من الجولة أو يعتمد إجابة", async () => {
  const { q } = await round();
  const touch = (element: ReturnType<typeof screen.getByText>, pageY: number) =>
    act(async () => {
      fireEvent.press(element, { nativeEvent: { pageX: 211, pageY } });
    });
  await touch(screen.getByText("اشرح لي"), 443);
  const assisted = await read();
  await tick(530);
  await touch(screen.getByText("الرئيسية"), 443);
  expect(screen.getByText("طريقة الحل")).toBeTruthy();
  await touch(screen.getByText("العودة للسؤال"), 355);
  expect(screen.getByText("عرض الشرح مجددًا")).toBeTruthy();
  const choices = screen.getAllByRole("button");
  await tick(535);
  await touch(choices[(q.answer + 1) % 4], 358);
  expect(await read()).toEqual(assisted);
  await tick(120);
  await touch(choices[q.answer], 355);
  expect((await read()).game?.score).toBe(4);
});

test("الخروج ينهي المئة وحدها ويحفظ الأخطاء وأثر المهارة والرقم دون بطاقة زائدة", async () => {
  const seed = start(initial(), 18);
  const first = current(seed);
  const lost = submit(seed, (first.answer + 1) % 4, first.id);
  await write(lost);
  await renderAsync(<App />);
  await tap("ابدأ جولة المئة");
  const q = current(await read());
  await pressOption(q.answer);
  await tick();
  const progress = await read();
  await tap("الرئيسية");
  expect(await read()).toEqual({ ...progress, game: null });
  expect(progress.errors).toEqual(lost.errors);
  for (const text of [
    /متابعة جولة المئة/,
    /ابدأ بالإحماء/,
    /هدفك التالي/,
    /أفضل نتيجة في جولة المئة/,
    /اجمع ١٠٠ نقطة/,
    /١٥ سؤالًا من أخطائك/,
  ])
    expect(screen.queryByText(text)).toBeNull();
  await tap("تقدّمي");
  expect(screen.getByText("تقدّمي في المهارات")).toBeTruthy();
  await tap("ألعاب");
  await tap("ابدأ جولة المئة");
  expect((await read()).game).toMatchObject({
    index: 0,
    score: 0,
    recordAtStart: 4,
  });
});
