import React from "react";
import { View, useWindowDimensions } from "react-native";
import { Button, colors as c, Figure, Line, styles as s } from "./ui";
import { Presentation, OptionContent } from "./Formats";
import { Illustration } from "./Scenery";
import { Diagram } from "./Diagram";
import { letters } from "./reading";
import { strategy } from "./strategies";
import { State } from "./engine";
import { availableLevels, Kite, KiteAction, kiteQuestion } from "./kiteEngine";

const weights = ["", "وزن ١ · سهل", "وزن ٢ · متوسط", "وزن ٣ · صعب"];
const rewards = [
  "",
  "عاين الهبّة المقبلة مرةً قبل قرارك ما دام النوعان باقيين.",
  "سلّح الواقي لتخسر مترين بدل أربعة عند الإرخاء في هبّة هابطة واحدة.",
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
          بطاقة واحدة من محاولاتك السابقة. اختر وزنًا لتكسب ميزته عند الصواب.
          الخطأ لا يكلّفك هبّة أو ارتفاعًا، والإجابة لا تدخل في الإتقان.
        </Line>
        {skip}
        {levels.map((level) => (
          <View key={level} style={s.card}>
            <Line>{rewards[level]}</Line>
            <Button
              primary
              label={weights[level]}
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
        {weights[q.level]}
      </Line>
      {choice !== null && (
        <Line title size={22} color={correct ? c.sea : c.wrong}>
          {correct ? "إجابة صحيحة!" : "لم تصب. ارتفاعك وهبّاتك محفوظة."}
        </Line>
      )}
      {correct ? (
        <Line>{rewards[q.level]}</Line>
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
                disabled={disabled}
                press={() => send({ choice: i })}
              />
            ))
          ) : (
            <View style={s.card}>
              <Line bold color={c.wrong}>
                {"اختيارك " + letters[choice] + "، " + q.choices[choice]}
              </Line>
              <Line>{q.explanations[choice]}</Line>
              <Line title>خطوات الحل</Line>
              <Line>{strategy(q).worked}</Line>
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
