import { DuneScreen } from "./dune/DuneScreen";
import React, { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Platform,
  ScrollView,
  StatusBar,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  bank,
  initial as initialState,
  start,
  startMistakes,
  markHint,
  State,
  stats,
  submit,
} from "./engine";
import { digits as d } from "./reading";
import { key, readAtLaunch, withoutMain, write } from "./storage";
import { Button, colors as c, Line, ReducedMotion, styles as s } from "./ui";
import { Round, skills } from "./Round";
import { ThemeBackdrop } from "./Scenery";
import { skillLevel, skillEvent } from "./audio/skill";
import { mainLevel, mainEvent } from "./audio/main";
import { mistakesLevel, mistakesEvent } from "./audio/mistakes";
import { SceneContext, useScene } from "./soundScene";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { kiteKey } from "./kiteStorage";
import { BottomTabs, Tab } from "./BottomTabs";
import { SnakeScreen } from "./SnakeScreen";
import { afterSnakeWrite, snakeKey } from "./snakeStorage";
import { BoutiqueScreen } from "./boutique/BoutiqueScreen";
import { afterBoutiqueWrite, boutiqueKey } from "./boutique/storage";
import { KiteScreen } from "./KiteScreen";
import { TowerScreen, TowerCard } from "./tower/TowerScreen";
import { clearRevision } from "./tower/revision";
import { afterTowerWrite, towerKey, withTowerLock } from "./tower/storage";
import { TapGuard } from "./TapGuard";
import { useMotion } from "./useMotion";
import { useSound } from "./useSound";

import existing from "./legacySkills.json";
const legacy: Record<string, string> = existing;
type Page =
  | Tab
  | "dune"
  | "boutique"
  | "kite"
  | "snake"
  | "tower"
  | "play"
  | "replace"
  | "clear";
type Action = "reset" | "save" | "answer" | "hint";
type Pending = { value: State; action: Action };
const events = { main: mainEvent, mistakes: mistakesEvent, skill: skillEvent };
const levels = { main: mainLevel, mistakes: mistakesLevel, skill: skillLevel };
const transitionMs = 600;
const storageTimeoutMs = 6000;

// Only waiting for writers and the shared lock can be cancelled. Once
// multiRemove starts, keep the app locked until storage confirms its outcome.
async function clearProgress(beginRemoval: () => boolean) {
  // A suspended tab may resume a queued lock before dispatching overdue timers.
  const expiresAt = Date.now() + storageTimeoutMs;
  let expired = false;
  const tooLate = () => expired || Date.now() >= expiresAt;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<false>((resolve) => {
    timeout = setTimeout(() => {
      expired = true;
      resolve(false);
    }, storageTimeoutMs);
  });
  const remove = Promise.all([
    afterSnakeWrite(),
    afterBoutiqueWrite(),
    afterTowerWrite(),
  ]).then(() => {
    if (tooLate()) return false;
    return withTowerLock(async () => {
      if (tooLate() || !beginRemoval()) return false;
      clearTimeout(timeout);
      await AsyncStorage.multiRemove([
        kiteKey,
        snakeKey,
        boutiqueKey,
        towerKey,
        key,
      ]);
      await clearRevision();
      return true;
    });
  });
  try {
    return await Promise.race([deadline, remove]);
  } finally {
    clearTimeout(timeout);
  }
}

function Solo() {
  const [state, set] = useState<State>();
  const [expanded, expand] = useState<number>();
  const pendingLesson = useRef<number | undefined>(undefined);
  const [page, go] = useState<Page>("home");
  const tab =
    page === "home" || page === "skills" || page === "settings"
      ? page
      : undefined;
  const [error, fail] = useState("");
  const [help, showHelp] = useState(false);
  const [busy, mark] = useState(false);
  const [transition, showTransition] = useState(false);
  const lock = useRef(false);
  const latest = useRef<State | undefined>(undefined);
  const pending = useRef<Pending | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scroll = useRef<ScrollView>(null);
  const towerButton = useRef<View>(null);
  const previousPage = useRef(page);
  const [replacement, replace] = useState<State>();
  const [reset, confirmReset] = useState(false);
  const [resetStep, setResetStep] = useState<"waiting" | "removing">();
  const sound = useSound();
  const motion = useMotion();
  const g = state?.game;
  const active = g && !g.done && g.mode !== "main";
  const room = g?.mode ?? "main";
  const cue = useScene(
    room,
    page === "play" && g && !g.done && !help && !busy && !error && !transition
      ? levels[room](g)
      : null,
    sound.channel,
  );
  const gameName = g?.lesson
    ? "تدريب " + skills[g.lesson]
    : g?.mode === "mistakes"
      ? "تحدّي أخطائي"
      : "جولة المئة";
  const showingSuccess = transition && !g?.done;
  useEffect(() => {
    const fromTower = previousPage.current === "tower";
    previousPage.current = page;
    if (Platform.OS === "web" && fromTower && page === "home") {
      towerButton.current?.focus();
      return;
    }
    if (page === "skills" && pendingLesson.current !== undefined) return;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page, state?.session, g?.index, g?.done, error]);
  useEffect(() => {
    void persist();
    return () => {
      pending.current = undefined;
      clearTimeout(timer.current);
    };
  }, []);
  function leaveReset() {
    if (lock.current || pending.current?.action !== "reset") return;
    // A rejected multiRemove may have removed only some games. Reload before
    // allowing play, even if the previous in-memory game looked valid.
    if (!state) return void persist();
    pending.current = undefined;
    setResetStep(undefined);
    fail("");
    go("settings");
  }
  function home() {
    if (lock.current) return;
    showHelp(false);
    sound.stop();
    if (state && g?.mode === "main" && !g.done)
      return void persist(withoutMain(state));
    go("home");
  }
  useEffect(() => {
    if (
      page === "boutique" ||
      page === "snake" ||
      page === "kite" ||
      page === "dune" ||
      page === "tower" ||
      (error && !resetStep)
    )
      return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (lock.current) return true;
      if (error && resetStep) {
        leaveReset();
        return true;
      }
      if (page === "home") return false;
      if (page === "clear") go("settings");
      else if (page === "play" && help) closeHelp();
      else if (page === "replace") go("play");
      else home();
      return true;
    });
    return () => back.remove();
  }, [page, help, error, resetStep]);
  async function persist(value?: State, action: Action = "save") {
    const answer = action === "answer";
    if (lock.current) return;
    lock.current = true;
    pending.current = value ? { value, action } : undefined;
    mark(true);
    fail("");
    setResetStep(action === "reset" ? "waiting" : undefined);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let removing = false;
    let saved: State;
    try {
      if (action === "reset" && value) {
        confirmReset(false);
        const removed = await clearProgress(() => {
          if (pending.current?.value !== value) return false;
          removing = true;
          setResetStep("removing");
          latest.current = undefined;
          set(undefined);
          timeout = setTimeout(
            () =>
              fail(
                "بدأ مسح التقدّم وتأخّر تأكيده. انتظر، وإذا طال الانتظار فأعد فتح التطبيق للتحقّق من التقدّم المتبقّي.",
              ),
            storageTimeoutMs,
          );
          return true;
        });
        if (!removed) {
          fail("طال الانتظار. أُلغي طلب المسح قبل أن يبدأ.");
          lock.current = false;
          return;
        }
        saved = value;
      } else {
        timeout = setTimeout(
          () =>
            fail(
              value
                ? "تأخّر الحفظ. إذا طال الانتظار، أعد فتح التطبيق لتراجع آخر تقدّم محفوظ."
                : "تأخّرت قراءة التقدّم. إذا طال الانتظار، أعد فتح التطبيق.",
            ),
          storageTimeoutMs,
        );
        if (value) {
          await write(value);
          saved = value;
        } else saved = await readAtLaunch();
      }
    } catch {
      if (action === "reset") {
        fail(
          removing
            ? "تعذّر إتمام مسح التقدّم. قد يكون بعض التقدّم قد مُسح."
            : "تعذّر بدء مسح التقدّم. أُلغي الطلب.",
        );
      } else {
        fail(
          value
            ? "تعذر حفظ التقدم. أعد المحاولة لإكمال الحفظ."
            : "تعذرت قراءة التقدم المحفوظ. أعد المحاولة أو ابدأ من جديد بعد مسح البيانات.",
        );
      }
      lock.current = false;
      return;
    } finally {
      clearTimeout(timeout);
      mark(false);
    }
    pending.current = undefined;
    setResetStep(undefined);
    latest.current = saved;
    showHelp(action === "hint");
    // Keep the answered card in place for one short, static acknowledgement.
    // Commit progress before presentation, including non-resumable rounds.
    const advance = answer && !saved.game!.done;
    if (!advance) set(saved);
    replace(undefined);
    fail("");
    go(value && saved.game ? "play" : "home");
    if (!answer) {
      lock.current = false;
      return;
    }
    // Storage already contains the next question or terminal result.
    // Keep the tap target locked until the first gesture has finished.
    showTransition(true);
    timer.current = setTimeout(() => {
      lock.current = false;
      if (advance) set(saved);
      showTransition(false);
    }, transitionMs);
    cue(events[room](saved.game!));
  }
  function begin(lesson?: number | "mistakes", focusId?: string) {
    if (lock.current || state !== latest.current) return;
    const value =
      lesson === "mistakes"
        ? startMistakes(state!)
        : start(state!, lesson, focusId);
    if (value === state) return;
    sound.stop();
    if (active) {
      replace(value);
      go("replace");
    } else void persist(value);
  }
  function answer(choice: number, id: string) {
    if (lock.current || !state || state !== latest.current) return;
    const value = submit(state, choice, id);
    if (value !== state) void persist(value, "answer");
  }
  function openSkills() {
    if (lock.current) return;
    sound.stop();
    pendingLesson.current = g?.lesson ?? expanded;
    go("skills");
  }
  function closeHelp() {
    showHelp(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function toggleHelp() {
    if (lock.current || !state || state !== latest.current || !g || g.done)
      return;
    if (help) return closeHelp();
    if (g.assisted) {
      showHelp(true);
      return;
    }
    // Never reveal steps until assistance is durable, including after a retry.
    void persist(markHint(state, g.ids[g.index]), "hint");
  }
  const disabled = busy || transition;
  if (state && page === "dune")
    return (
      <DuneScreen
        muted={sound.muted !== false}
        toggle={sound.toggle}
        exit={home}
        reduced={motion.reduced}
      />
    );
  const mute = (
    <>
      <Button
        label={sound.muted ? "تشغيل المؤثرات" : "كتم المؤثرات"}
        disabled={sound.muted === null}
        press={sound.toggle}
      />
      {sound.warning && <Line size={16}>تعذّر حفظ إعداد الصوت على الجهاز.</Line>}
    </>
  );
  if (
    state &&
    (page === "kite" ||
      page === "snake" ||
      page === "boutique" ||
      page === "tower")
  ) {
    const Game =
      page === "tower"
        ? TowerScreen
        : page === "boutique"
          ? BoutiqueScreen
          : page === "kite"
            ? KiteScreen
            : SnakeScreen;
    return (
      <ReducedMotion.Provider value={motion.reduced}>
        <SceneContext.Provider value={sound.channel}>
          <Game solo={state} mute={mute} exit={home} />
        </SceneContext.Provider>
      </ReducedMotion.Provider>
    );
  }
  const navigation =
    state && !error && tab ? (
      <BottomTabs
        current={tab}
        disabled={disabled}
        select={(next) => {
          if (lock.current) return;
          if (next === tab) scroll.current?.scrollTo({ y: 0, animated: false });
          else if (next === "skills") openSkills();
          else go(next);
        }}
      />
    ) : null;
  return (
    <ReducedMotion.Provider value={motion.reduced}>
      <ScrollView
        style={{ flex: 1 }}
        ref={scroll}
        contentContainerStyle={s.body}
      >
        <ThemeBackdrop session={state?.session ?? 0} />
        {error ? (
          <>
            <Line color={c.wrong} title>
              {error}
            </Line>
            {!busy && (
              <>
                <Button
                  primary
                  label="إعادة المحاولة"
                  press={() =>
                    persist(pending.current?.value, pending.current?.action)
                  }
                />
                {resetStep ? (
                  <Button
                    label={state ? "إلغاء" : "العودة إلى الألعاب"}
                    press={leaveReset}
                  />
                ) : (
                  !state && (
                    <Button
                      label={
                        reset
                          ? "تأكيد مسح التقدم والبدء من جديد"
                          : "مسح التقدم المحلي"
                      }
                      press={() =>
                        reset
                          ? persist(initialState(), "reset")
                          : confirmReset(true)
                      }
                    />
                  )
                )}
              </>
            )}
          </>
        ) : resetStep ? (
          <Line>
            {resetStep === "waiting"
              ? "في انتظار اكتمال الحفظ قبل المسح"
              : "جارٍ مسح التقدّم"}
          </Line>
        ) : !state ? (
          <Line>جارٍ تجهيز التدريب</Line>
        ) : (
          <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 14 }}>
            {page === "home" && (
              <>
                <View style={s.hero}>
                  <Line title size={32} color="white">
                    من سيقفل القدرات؟
                  </Line>
                  {(g?.done || active) && (
                    <Button
                      hero
                      label={(active ? "متابعة " : "نتيجة ") + gameName}
                      press={() => go("play")}
                    />
                  )}
                  <Button hero label="ابدأ جولة المئة" press={() => begin()} />
                </View>
                {state.previousBest > 0 && (
                  <Line size={16}>
                    {"رقم سابق مشترك " +
                      d(state.previousBest) +
                      " من ١٠٠، نوع الجولة غير محدّد."}
                  </Line>
                )}
                <Line title size={23}>
                  اختر تحدّيك
                </Line>
                <Button primary label="طلعة الطعس" press={() => go("dune")} />
                <TowerCard buttonRef={towerButton} open={() => go("tower")} />
                <Button primary label="العب على مهارة" press={openSkills} />
                <Button
                  label={
                    active && g.mode === "mistakes"
                      ? "ابدأ تحدّي أخطائي من جديد"
                      : "تحدّي أخطائي"
                  }
                  disabled={state.errors.length === 0}
                  press={() => begin("mistakes")}
                />
                {state.mistakesBest > 0 && (
                  <Line bold>
                    {"أفضل نتيجة في تحدّي أخطائي " +
                      d(state.mistakesBest) +
                      " من ١٠٠"}
                  </Line>
                )}
                {!state.errors.length && (
                  <Line size={16} color={c.muted}>
                    يُفتح بعد أول خطأ.
                  </Line>
                )}
                <Button primary label="خيط الريح" press={() => go("kite")} />
                <Button
                  primary
                  label="السلم والثعبان"
                  press={() => go("snake")}
                />
                <Button
                  primary
                  label="بوتيك اللمسة"
                  press={() => go("boutique")}
                />
              </>
            )}
            {page === "settings" && (
              <>
                <Line title size={26}>
                  الصوت والحركة
                </Line>
                {mute}
                <Button
                  label={
                    motion.system
                      ? "تقليل الحركة مفعّل من الجهاز"
                      : motion.reduced
                        ? "استعادة الحركة"
                        : "تقليل الحركة"
                  }
                  disabled={motion.system}
                  press={motion.toggle}
                />
                {motion.warning && <Line>تعذّر حفظ إعداد الحركة.</Line>}
                <View style={s.card}>
                  <Line title>الحفظ على الجهاز</Line>
                  <Line>
                    يُحفظ تقدّمك تلقائيًا على هذا الجهاز. عند مسحه تبقى إعدادات
                    الصوت والحركة.
                  </Line>
                  <Button label="مسح تقدّمي" press={() => go("clear")} />
                </View>
              </>
            )}
            {page === "clear" && (
              <>
                <Line title>
                  هل تريد مسح تقدّم جميع الألعاب والنقاط والأخطاء والتدريبات من
                  هذا الجهاز؟ لا يمكن التراجع.
                </Line>
                <Button
                  label="تأكيد حذف التقدّم"
                  press={() => persist(initialState(), "reset")}
                />
              </>
            )}
            {page === "replace" && (
              <>
                <Line title>
                  {"هل تريد إنهاء " +
                    gameName +
                    " والبدء من جديد؟ تبقى أخطاؤك وتقدّمك في المهارات محفوظين."}
                </Line>
                <Button
                  primary
                  label="إنهاء اللعب والبدء من جديد"
                  press={() => persist(replacement)}
                />
                <Button label={"متابعة " + gameName} press={() => go("play")} />
              </>
            )}
            {page === "play" && g && (
              <>
                <Round
                  key={state.session + "-" + g.index + "-" + g.done}
                  state={state}
                  success={showingSuccess}
                  scrollTo={(y) =>
                    scroll.current?.scrollTo({ y, animated: false })
                  }
                  help={help}
                  toggleHelp={toggleHelp}
                  answer={answer}
                  disabled={disabled}
                  replay={() =>
                    begin(
                      g.mode === "mistakes"
                        ? "mistakes"
                        : (g.lesson ?? undefined),
                    )
                  }
                />
              </>
            )}
            {page === "play" && g?.done && !!g.lesson && (
              <Button
                label="اختر مهارة أخرى"
                disabled={disabled}
                press={openSkills}
              />
            )}
            {page === "skills" && (
              <>
                <Line size={26} title>
                  تقدّمي في المهارات
                </Line>
                <Line>
                  أجب عن ٥ أسئلة متتالية إجابة صحيحة لتفوز. أول خطأ ينهي التحدّي.
                  لإتقان المهارة، حلّ ٦ أسئلة جديدة من أول محاولة دون شرح في
                  جلستين على الأقل.
                </Line>
                {Object.keys(skills)
                  .map(Number)
                  .map((l) => {
                    const t = stats(state, l);
                    return (
                      <View
                        style={s.card}
                        key={l}
                        onLayout={({ nativeEvent }) => {
                          // Measure after the previous lesson has collapsed.
                          if (pendingLesson.current !== l) return;
                          pendingLesson.current = undefined;
                          scroll.current?.scrollTo({
                            y: nativeEvent.layout.y,
                            animated: false,
                          });
                        }}
                      >
                        <Line bold color={c.sea}>
                          {"الدرس " + d(l) + " · " + t.label}
                        </Line>
                        <Line>
                          {"المحاولات " +
                            d(t.attempts) +
                            "، الصحيحة " +
                            d(t.correct)}
                        </Line>
                        <Button
                          label={"ابدأ تدريب " + skills[l]}
                          primary
                          press={() => begin(l)}
                        />
                        <Button
                          label={
                            (expanded === l
                              ? "أخفِ مهارات الدرس "
                              : "اختر مهارة للسؤال الأول من الدرس ") + d(l)
                          }
                          press={() => {
                            const next = expanded === l ? undefined : l;
                            pendingLesson.current = next;
                            expand(next);
                          }}
                        />
                        {l > 1 && g?.lesson === l && (
                          <Button
                            label="أول الدروس"
                            press={() =>
                              scroll.current?.scrollTo({
                                y: 0,
                                animated: false,
                              })
                            }
                          />
                        )}
                        {expanded === l && (
                          <>
                            <Line>
                              تبدأ بسؤال المهارة المختارة ثم تكمل بأربعة أسئلة
                              أخرى من الدرس نفسه.
                            </Line>
                            {bank
                              .filter((q) => q.lesson === l)
                              .map((q) => (
                                <Button
                                  key={q.id}
                                  label={q.skill ?? legacy[q.id]}
                                  press={() => begin(l, q.id)}
                                />
                              ))}
                          </>
                        )}
                      </View>
                    );
                  })}
              </>
            )}
            {page === "clear" && (
              <Button
                label="إلغاء"
                press={() => go("settings")}
                disabled={disabled}
              />
            )}
            {(page === "play" || page === "replace") && (
              <Button disabled={disabled} label="الرئيسية" press={home} />
            )}
            {busy && <Line>جارٍ الحفظ</Line>}
          </View>
        )}
        {page === "play" && mute}
      </ScrollView>
      {navigation && (
        // At extreme font sizes the bar scrolls independently of the lesson list.
        <ScrollView style={{ flexGrow: 0, maxHeight: "40%" }} bounces={false}>
          {navigation}
        </ScrollView>
      )}
    </ReducedMotion.Provider>
  );
}
class Boundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <View style={s.body}>
        <Line>تعذر عرض اللعبة.</Line>
        <Button
          label="إعادة المحاولة"
          press={() => this.setState({ failed: false })}
        />
      </View>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.page}>
        <StatusBar barStyle="dark-content" />
        <Boundary>
          <TapGuard>
            <Solo />
          </TapGuard>
        </Boundary>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
