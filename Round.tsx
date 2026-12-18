import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Text, View } from "react-native";
import { current, State } from "./engine";
import { digits as d, letters, speak } from "./reading";
import { Button, colors as c, Figure, Line, Meter, styles as s } from "./ui";
import { Formula, solution } from "./Formula";
import { strategy } from "./strategies";
import { scoreMessage } from "./reading";

export const skills: Record<number, string> = {
  18: "النسبة المئوية",
  19: "التغيّر في الأسعار",
  20: "التناسب الطردي والعكسي",
};

// Each new question or result has its own heading. Focusing it never activates an answer.
function Heading({
  text,
  label,
  color = c.ink,
}: {
  text: string;
  label: string;
  color?: string;
}) {
  const ref = useRef<Text>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (ref.current)
        AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
      else AccessibilityInfo.announceForAccessibility(speak(label));
    });
    return () => cancelAnimationFrame(frame);
  }, [label]);
  return (
    <Text
      ref={ref}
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
  disabled,
}: {
  state: State;
  answer: (choice: number, id: string) => void;
  replay: () => void;
  disabled: boolean;
}) {
  const g = state.game!;
  const q = current(state);
  const teaching = strategy(q);
  const [help, showHelp] = useState(false);
  const mode =
    g.mode === "mistakes"
      ? "تحدّي أخطائي"
      : g.lesson
        ? skills[g.lesson]
        : "جولة المئة";
  const total = d(g.ids.length);
  const score = g.lesson
    ? "الإجابات الصحيحة " + d(g.correct) + " من " + total
    : d(g.score) + " من ١٠٠ نقطة";
  if (g.done) {
    const result = g.won ? "فزت بالجولة!" : "خسرت الجولة";
    const formula = solution(q);
    const choice = g.choice!;
    const selected = "اختيارك " + letters[choice] + "، " + q.choices[choice];
    const solutionLabel =
      "الصواب " + letters[q.answer] + "، " + q.choices[q.answer];
    return (
      <>
        <View style={[s.hero, { backgroundColor: g.won ? c.sea : c.wrong }]}>
          <Heading
            text={result}
            color="white"
            label={result}
          />
          <Line bold size={25} color={c.gold}>
            {score}
          </Line>
          <Line color="white">
            {g.won
              ? "جميع إجاباتك صحيحة."
              : "توقفت عند السؤال " + d(g.index + 1) + " من " + total}
          </Line>
        </View>
        {!g.won && (
          <View style={s.card}>
            <Line title>{q.prompt}</Line>
            <Figure q={q} />
            <Line color={c.wrong} bold>
              {selected}
            </Line>
            <Line title>لماذا هذه الإجابة غير صحيحة؟</Line>
            <Line>{q.explanations[choice]}</Line>
            <Line title>خطوات الحل</Line>
            <Line>{teaching.worked}</Line>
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
      <Line color={c.sea}>{mode + "   ·   " + n}</Line>
      <Meter ratio={g.index / g.ids.length} />
      {!g.lesson && <Line size={16}>{scoreMessage(g.score)}</Line>}
      <Heading text={q.prompt} label={q.prompt} />
      <Figure q={q} />
      {q.choices.map((x, i) => (
        <Button
          key={q.id + i}
          disabled={disabled}
          label={letters[i] + "، " + x}
          hint="تنشيط الخيار يعتمد الإجابة فورًا"
          press={() => answer(i, q.id)}
        />
      ))}
      <Button
        label={help ? "إخفاء الشرح" : "اشرح لي"}
        disabled={disabled}
        press={() => showHelp(!help)}
      />
      {help && (
        <View style={s.card}>
          <Heading text="طريقة الحل" label="طريقة الحل" />
          <Line>{teaching.hint}</Line>
        </View>
      )}
    </>
  );
}
