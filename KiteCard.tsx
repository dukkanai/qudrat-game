import React from "react";
import { View, useWindowDimensions } from "react-native";
import {
  Button,
  TeachingLine,
  colors as c,
  Figure,
  Line,
  styles as s,
} from "./ui";
import { Presentation, OptionContent } from "./Formats";
import { Illustration } from "./Scenery";
import { Diagram } from "./Diagram";
import { letters } from "./reading";
import { strategy } from "./strategies";
import { State } from "./engine";
import {
  availableLevels,
  Kite,
  KiteAction,
  kiteQuestion,
  remaining,
} from "./kiteEngine";

const levelsText = ["", "سهل", "متوسط", "صعب"];
const rewards = [
  "",
  "عاين الهبّة المقبلة مرةً قبل قرارك ما دام النوعان باقيين.",
  "فعّل الواقي لتخسر مترين بدل أربعة عند الإرخاء في هبّة هابطة واحدة.",
  "معاينة واحدة وواقٍ واحد. اختر وقت كل منهما على حدة.",
];

export function KiteCard({
  k,
  solo,
  send,
  disabled,
}: {
  k: Kite;
  solo: State;
  send: (a: KiteAction) => void;
  disabled: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  // Build 6 could pause on a card with only upward gusts left.
  const onlyUp = remaining(k).down === 0;
  const skip = (
    <Button
      label="واصل بلا بطاقة"
      disabled={disabled}
      press={() => send("skip")}
    />
  );
  if (k.phase === "blocked")
    return (
      <>
        <Line>
          البطاقة معلّقة أثناء تحدٍّ آخر. يمكنك إنهاء التحدّي أو متابعة الطيران
          دونها.
        </Line>
        {skip}
      </>
    );
  if (k.phase === "offer") {
    const levels = availableLevels(k, solo);
    return (
      <>
        <Line title size={23}>
          استراحة الريح
        </Line>
        <Line>
          {onlyUp
            ? "بقيت هبّات صاعدة فقط. يمكنك مراجعة سؤال سابق بلا مكافأة أو متابعة الطيران."
            : "اختر مستوى سؤال من محاولاتك السابقة. إذا أصبت، تكسب ميزة تساعدك في الطيران."}
        </Line>
        <Line size={16}>
          الخطأ لا يكلّفك هبّة أو ارتفاعًا. لا تُحسب الإجابة ضمن الإتقان.
        </Line>
        {skip}
        {levels.map((level) => (
          <View key={level} style={s.card}>
            {!onlyUp && <Line>{rewards[level]}</Line>}
            <Button
              primary
              label={levelsText[level]}
              disabled={disabled}
              press={() => send({ level })}
            />
          </View>
        ))}
      </>
    );
  }
  const q = kiteQuestion(k);
  if (!q) return null;
  const choice = k.choice;
  const correct = choice === q.answer;
  return (
    <>
      <Line title color={c.sea}>
        {levelsText[q.level]}
      </Line>
      {choice !== null && (
        <Line title size={22} color={correct ? c.sea : c.wrong}>
          {correct ? "إجابة صحيحة!" : "لم تصب. ارتفاعك وهبّاتك محفوظة."}
        </Line>
      )}
      {correct ? (
        <Line>
          {onlyUp
            ? "بقيت هبّات صاعدة فقط. لا تحتاج إلى معاينة أو واقٍ."
            : rewards[q.level]}
        </Line>
      ) : (
        <>
          <Line bold>{q.prompt}</Line>
          <Presentation q={q} />
          <Figure q={q} />
          {q.diagram && <Diagram q={q} />}
          <Illustration q={q} />
          {choice === null ? (
            q.choices.map((x, i) => (
              <Button
                key={q.id + i}
                content={
                  q.format?.options && width / fontScale < 380
                    ? undefined
                    : OptionContent(q, i)
                }
                label={letters[i] + "، " + x}
                hint="تنشيط الخيار يعتمد الإجابة فورًا"
                disabled={disabled}
                press={() => send({ choice: i })}
              />
            ))
          ) : (
            <View style={s.card}>
              <Line bold color={c.wrong}>
                {"اختيارك " + letters[choice] + "، " + q.choices[choice]}
              </Line>
              <TeachingLine>{q.explanations[choice]}</TeachingLine>
              <Line title>خطوات الحل</Line>
              <TeachingLine>{strategy(q).worked}</TeachingLine>
              <Line bold color={c.sea}>
                {"الصواب " + letters[q.answer] + "، " + q.choices[q.answer]}
              </Line>
            </View>
          )}
        </>
      )}
      {choice === null ? (
        skip
      ) : (
        <Button
          label="عودة للطيران"
          primary
          disabled={disabled}
          press={() => send("continue")}
        />
      )}
    </>
  );
}
