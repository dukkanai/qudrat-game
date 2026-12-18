import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StatusBar, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  initial as initialState,
  start,
  startMistakes,
  State,
  stats,
  submit,
} from "./engine";
import { digits as d } from "./reading";
import { read, write } from "./storage";
import { Button, colors as c, Line, styles as s } from "./ui";
import { Round, skills } from "./Round";
import { useSound } from "./useSound";

type Page = "home" | "skills" | "play" | "replace" | "clear";
type Pending = { value: State; answer: boolean };
const transitionMs = 600;

function Solo() {
  const [state, set] = useState<State>();
  const [page, go] = useState<Page>("home");
  const [error, fail] = useState("");
  const [busy, mark] = useState(false);
  const [transition, showTransition] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const lock = useRef(false);
  const latest = useRef<State | undefined>(undefined);
  const pending = useRef<Pending | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scroll = useRef<ScrollView>(null);
  const [replacement, replace] = useState<State>();
  const [reset, confirmReset] = useState(false);
  const sound = useSound();
  const g = state?.game;
  const active = g && !g.done;
  const flashing = transition && !g?.done;
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page, state?.session, g?.index, g?.done, flashing, error]);
  useEffect(() => {
    void persist();
    return () => clearTimeout(timer.current);
  }, []);
  async function persist(value?: State, answer = false) {
    if (lock.current) return;
    lock.current = true;
    pending.current = value ? { value, answer } : undefined;
    mark(true);
    fail("");
    const timeout = setTimeout(
      () =>
        fail(
          "طال انتظار التخزين المحلي. إذا استمر الانتظار، أغلق التطبيق وافتحه للتحقق من آخر تقدم محفوظ.",
        ),
      6000,
    );
    let saved: State;
    try {
      if (value) {
        await write(value);
        saved = value;
      } else saved = await read();
    } catch {
      fail(
        value
          ? "تعذر حفظ التقدم. أعد المحاولة لإكمال الحفظ."
          : "تعذرت قراءة التقدم المحفوظ. أعد المحاولة أو ابدأ من جديد بعد مسح البيانات.",
      );
      lock.current = false;
      return;
    } finally {
      clearTimeout(timeout);
      mark(false);
    }
    pending.current = undefined;
    latest.current = saved;
    set(saved);
    replace(undefined);
    fail("");
    go(value && saved.game ? "play" : "home");
    setAdvanced(answer && !saved.game?.done);
    if (!answer) {
      lock.current = false;
      return;
    }
    // Storage already contains the next question or terminal result.
    // Keep the tap target locked until the first gesture has finished.
    showTransition(true);
    timer.current = setTimeout(() => {
      lock.current = false;
      showTransition(false);
    }, transitionMs);
    sound.feedback(!saved.game!.done || saved.game!.won, saved.game!.done);
  }
  function begin(lesson?: number | "mistakes") {
    if (lock.current || state !== latest.current) return;
    const value =
      lesson === "mistakes" ? startMistakes(state!) : start(state!, lesson);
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
    if (value !== state) void persist(value, true);
  }
  const disabled = busy || transition;
  const mute = (
    <>
      <Button
        label={sound.muted ? "تشغيل المؤثرات" : "كتم المؤثرات"}
        disabled={sound.muted === null || flashing}
        press={sound.toggle}
      />
      {sound.reader && (
        <Line size={16}>تتوقف المؤثرات تلقائيًا أثناء استخدام قارئ الشاشة.</Line>
      )}
      {sound.warning && <Line size={16}>تعذّر حفظ إعداد الصوت على الجهاز.</Line>}
    </>
  );
  return (
    <ScrollView ref={scroll} contentContainerStyle={s.body}>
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
                  persist(pending.current?.value, pending.current?.answer)
                }
              />
              {!state && (
                <Button
                  label={
                    reset
                      ? "تأكيد مسح التقدم والبدء من جديد"
                      : "مسح التقدم المحلي"
                  }
                  press={() =>
                    reset ? persist(initialState()) : confirmReset(true)
                  }
                />
              )}
            </>
          )}
        </>
      ) : !state ? (
        <Line>جارٍ تجهيز التدريب</Line>
      ) : (
        <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 14 }}>
          {page === "home" && (
            <>
              <View style={s.hero}>
                <Line bold color={c.mint}>
                  تحدّي الكمي · لعب فردي
                </Line>
                <Line title size={32} color="white">
                  من سيقفل القدرات؟
                </Line>
                <Line color={c.gold} size={22} bold>
                  {"أفضل جولة   " + d(state.best) + " من ١٠٠"}
                </Line>
                <Line color="white">
                  ١٥ سؤالًا بلا مؤقّت. أول خطأ ينهي الجولة. اجمع ١٠٠ نقطة لتفوز!
                </Line>
                {g && (
                  <Button
                    hero
                    label={active ? "متابعة اللعب" : "آخر نتيجة"}
                    press={() => {
                      setAdvanced(false);
                      go("play");
                    }}
                  />
                )}
                <Button label="ابدأ جولة المئة" press={() => begin()} />
              </View>
              <Line title size={23}>
                اختر تحدّيك
              </Line>
              <Button
                primary
                label="العب على مهارة"
                press={() => go("skills")}
              />
              <Button
                label="تحدّي أخطائي"
                disabled={state.errors.length === 0}
                press={() => begin("mistakes")}
              />
              <Line size={16} color={c.muted}>
                {state.errors.length
                  ? "١٥ سؤالًا تبدأ بأخطائك في كل مستوى وتكتمل بأسئلة قريبة منها."
                  : "مغلق حتى تخطئ أول مرة. بعدها يمكنك لعب جولة من ١٥ سؤالًا."}
              </Line>
              {mute}
              <Line size={16} color={c.muted}>
                ضغطة واحدة تعتمد إجابتك. تُحفظ نقاط اللعبة على جهازك ولا تعبّر عن
                درجة اختبار القدرات.
              </Line>
              <Button label="مسح تقدّمي" press={() => go("clear")} />
            </>
          )}
          {page === "clear" && (
            <>
              <Line title>
                هل تريد حذف جميع النقاط والأخطاء والتدريبات من هذا الجهاز؟ لا
                يمكن التراجع.
              </Line>
              <Button
                label="تأكيد حذف التقدّم"
                press={() => persist(initialState())}
              />
            </>
          )}
          {page === "replace" && (
            <>
              <Line title>
                بدء تدريب أو جولة جديدة ينهي اللعب الحالي. تبقى أخطاؤك وتقدّم
                المهارات محفوظين.
              </Line>
              <Button
                primary
                label="إنهاء الحالي والبدء"
                press={() => persist(replacement)}
              />
              <Button label="استئناف الحالي" press={() => go("play")} />
            </>
          )}
          {page === "play" && g && (
            <>
              {flashing ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[s.hero, { backgroundColor: c.sea }]}
                >
                  <Line title size={29} color="white">
                    إجابة صحيحة!
                  </Line>
                  <Line bold color={c.gold}>
                    {g.lesson
                      ? "الإجابات الصحيحة " + d(g.correct)
                      : d(g.score) + " من ١٠٠ نقطة"}
                  </Line>
                </View>
              ) : (
                <Round
                  key={state.session + "-" + g.index + "-" + g.done}
                  state={state}
                  advanced={advanced}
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
              )}
            </>
          )}
          {page === "skills" && (
            <>
              <Line size={26} title>
                تقدّمي في المهارات
              </Line>
              <Line>
                أجب عن خمسة أسئلة متتالية لتفوز. أول خطأ ينهي التحدّي. يعتمد
                الإتقان على حل ستة أسئلة جديدة من أول محاولة في جلستين على
                الأقل.
              </Line>
              {Object.keys(skills)
                .map(Number)
                .map((l) => {
                  const t = stats(state, l);
                  return (
                    <View style={s.card} key={l}>
                      <Line bold color={c.sea}>
                        {t.label}
                      </Line>
                      <Line>
                        {"المحاولات " +
                          d(t.attempts) +
                          "، الصحيحة " +
                          d(t.correct)}
                      </Line>
                      <Button
                        label={skills[l]}
                        primary
                        press={() => begin(l)}
                      />
                    </View>
                  );
                })}
            </>
          )}
          {page !== "home" && (
            <Button
              disabled={disabled}
              label="الرئيسية"
              press={() => {
                if (!lock.current) {
                  sound.stop();
                  go("home");
                }
              }}
            />
          )}
          {page === "play" && mute}
          {busy && <Line>جارٍ الحفظ</Line>}
        </View>
      )}
    </ScrollView>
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
          <Solo />
        </Boundary>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
