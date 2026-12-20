import React, { useLayoutEffect, useRef } from "react";
import { View, useWindowDimensions } from "react-native";
import { Heading } from "../Round";
import {
  Button,
  TeachingLine,
  colors as c,
  Figure,
  Line,
  styles as s,
} from "../ui";
import { Presentation, OptionContent } from "../Formats";
import { Illustration } from "../Scenery";
import { Diagram } from "../Diagram";
import { digits, letters } from "../reading";
import { strategy } from "../strategies";
import type { Ticket } from "./contracts";
import { success, ticketQuestion } from "./lessons";

type Props = {
  ticket: Ticket;
  disabled: boolean;
  answer: (n: number) => void;
  help: () => void;
  hidden: boolean;
  reveal: (target: View | null) => void;
};

export function Station(props: Props) {
  return <Question key={props.ticket.id} {...props} />;
}

function Question({ ticket, disabled, answer, help, hidden, reveal }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const question = useRef<View>(null);
  const explanation = useRef<View>(null);
  const q = ticketQuestion(ticket);
  const i = ticket.choice;
  const show = ticket.assisted && !hidden;
  const previous = useRef(show);
  useLayoutEffect(() => {
    if (i === null && previous.current !== show)
      reveal(show ? explanation.current : question.current);
    previous.current = show;
  }, [show, i, reveal]);
  const title = success(ticket) ? "إجابة صحيحة" : "إجابة غير صحيحة";
  const option = (n: number) => letters[n] + "، " + q.choices[n];
  const steps = strategy(q).hint.split("\n");
  return (
    <View style={s.card} ref={question} collapsable={false}>
      <Heading
        focus={i === null && !show}
        text={q.prompt}
        label={[q.prompt, q.format?.alt].filter(Boolean).join(" ")}
      />
      <Line bold color={c.sea}>
        {["", "سهل", "متوسط", "صعب"][q.level]}
      </Line>
      <Presentation q={q} />
      <Figure q={q} />
      {q.diagram && <Diagram q={q} />}
      <Illustration q={q} />
      {i === null ? (
        <>
          {q.choices.map((_, n) => (
            <Button
              key={n}
              content={
                q.format?.options && width / fontScale < 380
                  ? undefined
                  : OptionContent(q, n)
              }
              label={option(n)}
              hint="تنشيط الخيار يعتمد الإجابة فورًا"
              disabled={disabled}
              press={() => answer(n)}
            />
          ))}
          <Button
            label={
              show
                ? "إخفاء الشرح"
                : ticket.assisted
                  ? "عرض الشرح مجددًا"
                  : "اشرح لي"
            }
            disabled={disabled}
            scrollsToHint
            press={help}
          />
          {show && (
            <View ref={explanation} collapsable={false} style={{ gap: 12 }}>
              <Heading text="طريقة الحل" label="طريقة الحل" />
              <Line size={16}>
                تُسجّل هذه المحاولة بمساعدة حتى لو أخفيت الشرح.
              </Line>
              {steps.map((line, n) => (
                <View key={n}>
                  {n > 0 && (
                    <Line bold color={c.sea}>
                      {n === steps.length - 1
                        ? "دورك الآن"
                        : "الخطوة " + digits(n)}
                    </Line>
                  )}
                  <TeachingLine bold={n === 0}>{line}</TeachingLine>
                </View>
              ))}
              <Button
                label="العودة للسؤال"
                scrollsToHint
                disabled={disabled}
                press={help}
              />
            </View>
          )}
        </>
      ) : (
        <>
          <Heading
            text={title}
            label={title}
            color={success(ticket) ? c.sea : c.wrong}
          />
          <Line bold>{"اختيارك " + option(i)}</Line>
          {!success(ticket) && <TeachingLine>{q.explanations[i]}</TeachingLine>}
          <Line title>خطوات الحل</Line>
          <TeachingLine>{strategy(q).worked}</TeachingLine>
          {!success(ticket) && (
            <Line bold color={c.sea}>
              {"الصواب " + option(q.answer)}
            </Line>
          )}
        </>
      )}
    </View>
  );
}
