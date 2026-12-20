import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Platform,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { current, State } from "./engine";
import { digits as d, letters, speak } from "./reading";
import {
  Button,
  TeachingLine,
  colors as c,
  Figure,
  Line,
  Meter,
  styles as s,
} from "./ui";
import { Formula, solution } from "./Formula";
import { strategy } from "./strategies";
import { Route } from "./Route";
import { Ladder, station } from "./Ladder";
import { Illustration } from "./Scenery";

import lessonNames from "./lessons.json";
import { Presentation, OptionContent } from "./Formats";
import { Diagram } from "./Diagram";
export const skills: Record<number, string> = lessonNames;

// Each new question or result has its own heading. Focusing it never activates an answer.
export function Heading({
  text,
  label,
  color = c.ink,
  focus = true,
}: {
  text: string;
  label: string;
  color?: string;
  focus?: boolean;
}) {
  const ref = useRef<Text>(null);
  useEffect(() => {
    if (!focus) return;
    const frame = requestAnimationFrame(() => {
      if (Platform.OS === "web") {
        ref.current?.focus();
        return;
      }
      if (
        ref.current &&
        typeof AccessibilityInfo.sendAccessibilityEvent === "function"
      )
        AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
      else AccessibilityInfo.announceForAccessibility(speak(label));
    });
    return () => cancelAnimationFrame(frame);
  }, [label, focus]);
  return (
    <Text
      ref={ref}
      {...(Platform.OS === "web" && focus ? { tabIndex: -1 } : {})}
      accessible
      accessibilityRole="header"
      accessibilityLanguage="ar-SA"
      accessibilityLabel={speak(label)}
      style={{
        color,
        fontSize: 23,
        fontWeight: "700",
        textAlign: "right",
        writingDirection: "rtl",
      }}
    >
      {text}
    </Text>
  );
}

export function Round({
  state,
  answer,
  replay,
  help,
  toggleHelp,
  success,
  scrollTo,
  disabled,
}: {
  state: State;
  answer: (choice: number, id: string) => void;
  replay: () => void;
  help: boolean;
  toggleHelp: () => void;
  success: boolean;
  scrollTo: (y: number) => void;
  disabled: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const g = state.game!;
  const q = current(state);
  const teaching = strategy(q);
  const steps = teaching.hint.split("\n");

  const mode =
    g.mode === "mistakes"
      ? "تحدّي أخطائي"
      : g.lesson
        ? skills[g.lesson]
        : "سُلّم المئة";
  const total = d(g.ids.length);
  const score = g.lesson
    ? "أصبت في " + d(g.correct) + " من " + total
    : d(g.score) + " من ١٠٠ نقطة";
  if (g.done) {
    const result = g.won ? "فزت بالجولة!" : "انتهت الجولة";
    const formula = solution(q);
    const choice = g.choice!;
    const selected = "اختيارك " + letters[choice] + "، " + q.choices[choice];
    const solutionLabel =
      "الصواب " + letters[q.answer] + "، " + q.choices[q.answer];
    return (
      <>
        <View style={[s.hero, { backgroundColor: g.won ? c.sea : c.wrong }]}>
          <Heading text={result} color="white" label={result} />
          <Line bold size={25} color={c.gold}>
            {score}
          </Line>
          {!g.lesson && (
            <Line bold color="white">
              {station(g.score) +
                (g.recordAtStart !== undefined && g.score > g.recordAtStart
                  ? "   ·   رقم شخصي جديد!"
                  : "")}
            </Line>
          )}
          <Line color="white">
            {g.won
              ? "جميع إجاباتك صحيحة."
              : "توقفت عند السؤال " + d(g.index + 1) + " من " + total}
          </Line>
        </View>
        {!g.won && (
          <View style={s.card}>
            <Line
              title
              spoken={[q.prompt, q.format?.alt].filter(Boolean).join(" ")}
            >
              {q.prompt}
            </Line>
            <Presentation q={q} />
            <Figure q={q} />
            {q.diagram && <Diagram q={q} />}
            <Illustration q={q} />
            <Line color={c.wrong} bold>
              {selected}
            </Line>
            <Line title>أين الخطأ؟</Line>
            <TeachingLine>{q.explanations[choice]}</TeachingLine>
            <Line title>خطوات الحل</Line>
            <TeachingLine>{teaching.worked}</TeachingLine>
            <Line bold color={c.sea}>
              {solutionLabel}
            </Line>
            {formula && <Formula expr={formula} />}
          </View>
        )}
        <Button
          primary
          disabled={disabled}
          label={
            g.mode === "mistakes"
              ? "أعد تحدّي أخطائي"
              : g.lesson
                ? "أعد تحدّي المهارة"
                : "جولة جديدة"
          }
          press={replay}
        />
      </>
    );
  }
  const n = "السؤال " + d(g.index + 1) + " من " + total;
  return (
    <>
      <Line
        color={c.sea}
        spoken={
          g.lesson && g.correct ? "إجابة صحيحة. " + mode + "، " + n : undefined
        }
      >
        {mode + "   ·   " + n}
      </Line>
      {g.lesson ? (
        <Meter ratio={g.index / g.ids.length} />
      ) : (
        <Ladder state={state} />
      )}
      <Route mode={g.lesson ? "skill" : g.mode} index={g.index} />
      <Heading
        focus={!help && !success}
        text={q.prompt}
        label={[q.prompt, q.format?.alt].filter(Boolean).join(" ")}
      />
      <Presentation q={q} />
      <Figure q={q} />
      {q.diagram && <Diagram q={q} />}
      <Illustration q={q} />
      {q.choices.map((x, i) => (
        <Button
          key={q.id + i}
          content={
            q.format?.options && width / fontScale < 380
              ? undefined
              : OptionContent(q, i)
          }
          tone={success && i === q.answer ? "yes" : undefined}
          disabled={disabled}
          label={letters[i] + "، " + x}
          hint="تنشيط الخيار يعتمد الإجابة فورًا"
          press={() => answer(i, q.id)}
        />
      ))}
      <Button
        label={
          help ? "إخفاء الشرح" : g.assisted ? "عرض الشرح مجددًا" : "اشرح لي"
        }
        disabled={disabled}
        scrollsToHint
        press={toggleHelp}
      />
      {help && (
        <View style={s.card} onLayout={(e) => scrollTo(e.nativeEvent.layout.y)}>
          <Heading text="طريقة الحل" label="طريقة الحل" />
          <Line size={16} color={c.muted}>
            {g.lesson
              ? "مع الشرح، لا يُحسب هذا السؤال ضمن إتقان المهارة."
              : "إذا أصبت فلك كامل النقاط. مع الشرح، لا يُحسب هذا السؤال ضمن إتقان المهارة."}
          </Line>
          {steps.map((line, i) => (
            <View key={i} style={{ gap: 4 }}>
              {i > 0 && (
                <Line size={16} color={c.sea} bold>
                  {i === steps.length - 1 ? "دورك الآن" : "الخطوة " + d(i)}
                </Line>
              )}
              <TeachingLine bold={i === 0}>{line}</TeachingLine>
            </View>
          ))}
          <Button
            label="العودة للسؤال"
            disabled={disabled}
            scrollsToHint
            press={toggleHelp}
          />
        </View>
      )}
    </>
  );
}
