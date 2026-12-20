import React, { useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { Diagram } from "../Diagram";
import { Formula, solution } from "../Formula";
import { OptionContent, Presentation } from "../Formats";
import { Heading } from "../Round";
import { Illustration } from "../Scenery";
import type { Question } from "../engine";
import { digits as d, letters } from "../reading";
import { strategy } from "../strategies";
import {
  Button,
  colors as c,
  Figure,
  Line,
  styles as s,
  TeachingLine,
} from "../ui";
import { TURNS, type Tower, type TowerAction } from "./game";

const levels = ["", "سهل", "متوسط", "صعب"];
export const weights = ["", "خفيفة", "متوسطة", "ثقيلة"];

function Worked({ q, choice }: { q: Question; choice: number }) {
  const formula = solution(q);
  return (
    <View style={s.card}>
      {choice !== q.answer && (
        <>
          <Line color={c.wrong} bold>
            {"اختيارك " + letters[choice] + "، " + q.choices[choice]}
          </Line>
          <Line title>أين الخطأ؟</Line>
          <TeachingLine>{q.explanations[choice]}</TeachingLine>
        </>
      )}
      <Line title>خطوات الحل</Line>
      <TeachingLine>{strategy(q).worked}</TeachingLine>
      <Line bold color={c.sea}>
        {"الصواب " + letters[q.answer] + "، " + q.choices[q.answer]}
      </Line>
      {formula && <Formula expr={formula} />}
    </View>
  );
}

export function Challenge({
  game,
  q,
  busy,
  send,
  scrollTo,
  controls,
}: {
  game: Tower;
  q: Question;
  busy: boolean;
  send: (action: TowerAction) => void;
  scrollTo?: (y: number) => void;
  controls?: (reviewing: boolean) => React.ReactNode;
}) {
  const { width, fontScale } = useWindowDimensions();
  const [review, show] = useState(false);
  const placing = game.phase === "placing";
  const wrong = game.phase === "feedback";
  const result = "فاتتك القطعة وبقي البرج ثابتًا";
  return (
    <>
      {placing && controls?.(review)}
      {placing && (
        <Button
          label={review ? "أخفِ الحل" : "راجع الحل"}
          press={() => {
            if (review) scrollTo?.(0);
            show(!review);
          }}
          disabled={busy}
          scrollsToHint
        />
      )}
      {(!placing || review) && (
        <>
          {wrong && <Heading color={c.wrong} label={result} text={result} />}
          {!placing && (
            <Line size={16} color={c.sea} bold>
              {"السؤال " +
                d(game.turn + 1) +
                " من " +
                d(TURNS) +
                "   ·   " +
                levels[q.level] +
                "   ·   قطعة " +
                weights[q.level]}
            </Line>
          )}
          <View
            onLayout={
              review
                ? ({ nativeEvent }) =>
                    scrollTo?.(Math.max(0, nativeEvent.layout.y - 78))
                : undefined
            }
          >
            <Heading
              text={q.prompt}
              label={[q.prompt, q.format?.alt].filter(Boolean).join(" ")}
              focus={!wrong}
            />
          </View>
          <Presentation q={q} />
          <Figure q={q} />
          {q.diagram && <Diagram q={q} />}
          <Illustration q={q} />
          {wrong || placing ? (
            <Worked q={q} choice={game.choice!} />
          ) : (
            q.choices.map((value, i) => (
              <Button
                key={q.id + i}
                content={
                  q.format?.options && width / fontScale < 380
                    ? undefined
                    : OptionContent(q, i)
                }
                label={letters[i] + "، " + value}
                hint="تنشيط الخيار يعتمد الإجابة فورًا"
                disabled={busy}
                press={() => send({ choice: i })}
              />
            ))
          )}
          {wrong && (
            <Button
              label={game.turn + 1 === TURNS ? "عرض النتيجة" : "السؤال التالي"}
              primary
              press={() => send("continue")}
              disabled={busy}
            />
          )}
        </>
      )}
    </>
  );
}
