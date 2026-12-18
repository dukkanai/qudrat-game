import { Formula, solution } from "./Formula";
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ScrollView, StatusBar, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  initial as initialState,
  bank,
  current,
  next,
  points,
  Question,
  start,
  State,
  stats,
  submit,
} from "./engine";
import { digits as d, letters, speak } from "./reading";
import { read, write } from "./storage";
import { Button, colors as c, Figure, Line, Meter, styles as s } from "./ui";

const skills: Record<number, string> = {
  18: "النسبة المئوية",
  19: "التغيّر في الأسعار",
  20: "التناسب الطردي والعكسي",
};
type Page = "home" | "skills" | "errors" | "play" | "replace" | "clear";
function explanation(q: Question, i: number) {
  return [
    i === q.answer ? "إجابة صحيحة" : "إجابة غير صحيحة",
    q.explanations[i],
    ...(i === q.answer
      ? []
      : [
          "الصواب هو " + letters[q.answer] + "، " + q.choices[q.answer],
          q.explanations[q.answer],
        ]),
  ].join("\n");
}
function Play({
  state,
  save,
  reveal,
}: {
  state: State;
  reveal: (y: number) => void;
  save: (value: State) => void;
}) {
  const g = state.game!;
  const q = current(state);
  const a = g.choice;
  const formula = solution(q);
  const feedback = a === null ? "" : explanation(q, a);
  useEffect(() => {
    if (feedback && !g.done)
      AccessibilityInfo.announceForAccessibility(speak(feedback));
  }, [feedback, g.done]);
  if (g.done)
    return (
      <View style={s.hero}>
        <Line color={c.mint} title size={25}>
          {g.lesson ? "اكتمل التدريب" : "اكتملت الجولة"}
        </Line>
        {!g.lesson && (
          <Line color={c.gold} size={34} bold>
            {d(g.score) + " من ١٠٠ نقطة"}
          </Line>
        )}
        <Line color="white">
          {"الإجابات الصحيحة " + d(g.correct) + " من " + d(g.ids.length)}
        </Line>
        <Button
          label={g.lesson ? "تدريب آخر" : "جولة جديدة"}
          press={() => save(start(state, g.lesson ?? undefined))}
        />
      </View>
    );
  return (
    <>
      <Line title color={c.sea}>
        {"السؤال " +
          d(g.index + 1) +
          " من " +
          d(g.ids.length) +
          "   ·   " +
          skills[q.lesson]}
      </Line>
      <Meter ratio={(g.index + Number(a !== null)) / g.ids.length} />
      {!g.lesson && (
        <Line size={16}>
          {"نقاطك " + d(g.score) + " من ١٠٠   ·   قيمة السؤال " + d(points(q))}
        </Line>
      )}
      <Line title size={23}>
        {q.prompt}
      </Line>
      <Figure q={q} />
      {q.choices.map((x, i) => (
        <Button
          key={q.id + i}
          disabled={a !== null}
          selected={a === i}
          tone={
            a === null
              ? undefined
              : i === q.answer
                ? "yes"
                : a === i
                  ? "no"
                  : undefined
          }
          label={
            letters[i] +
            "، " +
            x +
            (a === i ? "  ·  اختيارك" : "") +
            (a !== null && i === q.answer ? "  ·  صحيح" : "")
          }
          hint={a === null ? "تنشيط الخيار يعتمد الإجابة فورًا" : undefined}
          press={() => save(submit(state, i))}
        />
      ))}
      {a !== null && (
        <>
          <View onLayout={(e) => reveal(e.nativeEvent.layout.y)} style={s.card}>
            <Line color={a === q.answer ? c.sea : c.wrong} bold>
              {feedback}
            </Line>
            {formula && <Formula expr={formula} />}
          </View>
          <Button
            primary
            label={
              g.index + 1 === g.ids.length ? "عرض النتيجة" : "السؤال التالي"
            }
            press={() => save(next(state))}
          />
        </>
      )}
    </>
  );
}
function Solo() {
  const [state, set] = useState<State>();
  const [page, go] = useState<Page>("home");
  const [error, fail] = useState("");
  const [busy, mark] = useState(false);
  const lock = useRef(false);
  const pending = useRef<State | null>(null);
  const scroll = useRef<ScrollView>(null);
  const [replacement, replace] = useState<State>();
  const g = state?.game;
  const active = g && !g.done;
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [page, g?.index, g?.done, error]);
  async function persist(value?: State) {
    if (lock.current) return;
    lock.current = true;
    pending.current = value ?? null;
    mark(true);
    fail("");
    const timer = setTimeout(
      () =>
        fail(
          "طال انتظار التخزين المحلي. إذا استمر الانتظار، أغلق التطبيق وافتحه للتحقق من آخر تقدم محفوظ.",
        ),
      6000,
    );
    try {
      if (value) {
        await write(value);
        replace(undefined);
        pending.current = null;
        set(value);
        go(value.game ? "play" : "home");
      } else set(await read());
      fail("");
    } catch {
      fail(
        value
          ? "تعذر حفظ التقدم. أعد المحاولة لإكمال الحفظ."
          : "تعذرت قراءة التقدم المحفوظ. أعد المحاولة أو ابدأ من جديد بعد مسح البيانات.",
      );
    } finally {
      clearTimeout(timer);
      lock.current = false;
      mark(false);
    }
  }
  useEffect(() => {
    void persist();
  }, []);
  function begin(lesson?: number, id?: string) {
    const value = start(state!, lesson, id);
    if (active) {
      replace(value);
      go("replace");
    } else void persist(value);
  }
  const [reset, confirmReset] = useState(false);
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
                press={() => persist(pending.current ?? undefined)}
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
                  ١٥ سؤالًا بلا مؤقّت. نقاط اللعبة لا تعبّر عن درجة اختبار القدرات.
                </Line>
                {active && (
                  <Button hero label="متابعة اللعب" press={() => go("play")} />
                )}
                <Button label="ابدأ جولة المئة" press={() => begin()} />
              </View>
              <Line title size={23}>
                مسار التدريب
              </Line>
              <Button
                primary
                label="العب على مهارة"
                press={() => go("skills")}
              />
              <Button
                label={"دفتر أخطائي   ·   " + d(state.errors.length)}
                press={() => go("errors")}
              />
              <Line size={16} color={c.muted}>
                يُحفظ تقدّمك على هذا الجهاز. ضغطة واحدة تعتمد إجابتك.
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
            <Play
              reveal={(y) => scroll.current?.scrollTo({ y, animated: false })}
              state={state}
              save={persist}
            />
          )}
          {page === "skills" && (
            <>
              <Line size={26} title>
                تقدّمي في المهارات
              </Line>
              <Line>
                تدرّب على خمسة أسئلة. يعتمد الإتقان على حل ستة أسئلة جديدة من أول
                محاولة في جلستين على الأقل.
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
          {page === "errors" && (
            <>
              <Line title size={26}>
                دفتر أخطائي
              </Line>
              {!state.errors.length && <Line>لا توجد أخطاء حتى الآن.</Line>}
              {state.errors.map(({ id, choice }) => {
                const q = bank.find((x) => x.id === id)!;
                return (
                  <View style={s.card} key={id}>
                    <Line bold>{q.prompt}</Line>
                    <Figure q={q} />
                    <Line color={c.wrong}>
                      {"اختيارك " + letters[choice] + "، " + q.choices[choice]}
                    </Line>
                    <Line>{explanation(q, choice)}</Line>
                    <Button
                      primary
                      label="جرّب سؤالًا مختلفًا"
                      press={() => begin(q.lesson, id)}
                    />
                  </View>
                );
              })}
            </>
          )}
          {page !== "home" && (
            <Button label="الرئيسية" press={() => go("home")} />
          )}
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
        <Line>تعذر عرض التدريب.</Line>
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
