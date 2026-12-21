import React, { useContext, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { Heading } from "./Round";
import { State } from "./engine";
import {
  Button,
  colors as c,
  TeachingLine,
  Figure,
  Line,
  ReducedMotion,
  styles as s,
} from "./ui";
import { Presentation, OptionContent } from "./Formats";
import { Illustration } from "./Scenery";
import { Diagram } from "./Diagram";
import { digits as d, letters } from "./reading";
import { strategy } from "./strategies";
import { useScene } from "./soundScene";
import { SnakeMotion } from "./SnakeMotion";
import {
  answerSnake,
  finish as finalCell,
  nextSnake,
  Snake,
  snakeQuestion,
  startSnake,
} from "./snakeEngine";
import { readSnake, writeSnake } from "./snakeStorage";

const difficulty = ["", "سهل", "متوسط", "صعب"];
const distance = ["", "خانة واحدة", "خانتين", "ثلاث خانات"];
function outcome(state: Snake) {
  const m = state.last!;
  if (m.kind === "stay")
    return "إجابة غير صحيحة. بقيت في الخانة " + d(m.from) + ".";
  if (state.phase === "won") return "فزت! وصلت إلى الخانة ٣٦.";
  const step = "إجابة صحيحة. من " + d(m.from) + " إلى " + d(m.landed);
  if (m.kind === "snake")
    return step + "، ثم هبطت من رأس الثعبان إلى " + d(m.to) + ".";
  if (m.kind === "ladder") return step + "، ثم صعدت السلم إلى " + d(m.to) + ".";
  return step + ".";
}

function Rules() {
  return (
    <View style={s.card}>
      <Line title>كيف تلعب؟</Line>
      <Line>
        ابدأ من ١ واتبع الأرقام المتعرّجة. تفوز حين تصل إلى ٣٦ أو تتجاوزها.
      </Line>
      <Line>
        أجب بدل رمي النرد. عند الصواب تتقدّم خانة للسهل وخانتين للمتوسط وثلاث
        خانات للصعب.
      </Line>
      <Line bold>إذا أخطأت تبقى مكانك وتواصل اللعب.</Line>
      <Line>
        تصعد إذا توقّفت عند قاعدة سلّم، ولا تهبط إلا إذا توقّفت عند رأس ثعبان.
        المرور بهما لا يغيّر مكانك، والانتقال مرة واحدة في كل دور.
      </Line>
      <Line size={16}>
        تُحفظ اللعبة على الجهاز ولا تُحتسب ضمن إتقان المهارات أو أخطائي.
      </Line>
    </View>
  );
}

function Card({
  state,
  choose,
  disabled,
}: {
  state: Snake;
  choose: (i: number) => void;
  disabled: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const q = snakeQuestion(state),
    i = state.choice;
  const instruction =
    difficulty[q.level] + " · تتقدّم " + distance[q.level] + " عند الصواب";
  return (
    <>
      {i === null ? (
        <>
          <Heading
            text={q.prompt}
            label={[q.prompt, q.format?.alt].filter(Boolean).join(" ")}
          />
          <Line bold color={c.sea}>
            {instruction}
          </Line>
        </>
      ) : (
        <Line bold>{q.prompt}</Line>
      )}
      <Presentation q={q} />
      <Figure q={q} />
      {q.diagram && <Diagram q={q} />}
      <Illustration q={q} />
      {i === null ? (
        q.choices.map((option, n) => (
          <Button
            key={q.id + n}
            content={
              q.format?.options && width / fontScale < 380
                ? undefined
                : OptionContent(q, n)
            }
            label={letters[n] + "، " + option}
            hint="تنشيط الخيار يعتمد الإجابة فورًا"
            disabled={disabled}
            press={() => choose(n)}
          />
        ))
      ) : (
        <View style={s.card}>
          <Line color={c.wrong} bold>
            {"اختيارك " + letters[i] + "، " + q.choices[i]}
          </Line>
          <TeachingLine>{q.explanations[i]}</TeachingLine>
          <Line title>خطوات الحل</Line>
          <TeachingLine>{strategy(q).worked}</TeachingLine>
          <Line color={c.sea} bold>
            {"الصواب " + letters[q.answer] + "، " + q.choices[q.answer]}
          </Line>
        </View>
      )}
    </>
  );
}

type Props = {
  solo: State;
  mute: React.ReactNode;
  exit: () => void;
};
export function SnakeScreen({ solo, mute, exit }: Props) {
  const [state, set] = useState<Snake | null>();
  const [moving, animate] = useState(false);
  const [busy, mark] = useState(false);
  const [rules, show] = useState(false);
  const [error, fail] = useState("");
  const cue = useScene(
    "snake",
    state?.phase !== "question" || rules || busy || error
      ? null
      : state.position <= finalCell / 3
        ? 0
        : state.position <= (2 * finalCell) / 3
          ? 1
          : 2,
  );
  const reduced = useContext(ReducedMotion);
  const scroll = useRef<ScrollView>(null);
  const current = useRef<Snake | null | undefined>(undefined);
  const retry = useRef<Snake | undefined>(undefined);
  const lock = useRef(false);
  const alive = useRef(false);
  const delay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const excluded = solo.game && !solo.game.done ? solo.game.ids : [];
  useEffect(() => {
    // Both the return button and Android back replace the board with the card.
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [rules]);
  useEffect(() => {
    alive.current = true;
    void commit();
    return () => {
      alive.current = false;
      clearTimeout(delay.current);
    };
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (rules) show(false);
      else if (!lock.current || error) exit();
      return true;
    });
    return () => back.remove();
  }, [exit, rules, error]);
  function unlock() {
    lock.current = false;
    mark(false);
  }
  function finish() {
    animate(false);
    unlock();
    const saved = current.current;
    if (saved?.phase === "won") cue("win");
    else if (saved?.last?.kind === "step") cue("gain");
  }
  // Lock synchronously, then publish only a durable state. Retrying never draws
  // a second card and reopening never schedules an already committed move.
  async function commit(next?: Snake) {
    if (lock.current || state !== current.current) return;
    lock.current = true;
    retry.current = next;
    mark(true);
    fail("");
    const wait = setTimeout(() => {
      if (alive.current) fail("تأخّر الحفظ. عند العودة ستجد آخر حركة محفوظة.");
    }, 6000);
    let saved;
    try {
      if (next) {
        await writeSnake(next);
        saved = next;
      } else saved = await readSnake();
    } catch {
      if (alive.current) {
        fail(
          next
            ? "تعذّر الحفظ. أعد المحاولة لحفظ القرار نفسه."
            : "تعذّرت استعادة اللوحة. لم نستبدل بياناتك.",
        );
        unlock();
      }
      return;
    } finally {
      clearTimeout(wait);
    }
    if (!alive.current) return;
    retry.current = undefined;
    current.current = saved;
    set(saved);
    show(false);
    fail("");
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (!next) {
      unlock();
      return;
    }
    const moved = next.last && next.last.kind !== "stay";
    if (moved && !reduced) animate(true);
    else delay.current = setTimeout(unlock, 400);
    if (!next.last) cue("start");
    else if (!moved) cue("miss");
    else if (reduced) {
      if (next.phase === "won") cue("win");
      else if (next.last.kind === "ladder") cue("special");
      else if (next.last.kind === "snake") cue("slide");
      else cue("gain");
    }
  }
  const answering = state?.phase === "question";
  const message = state?.last ? outcome(state) : "";
  return (
    <ScrollView ref={scroll} contentContainerStyle={s.body}>
      <Line title size={24}>
        السلم والثعبان
      </Line>
      {error ? (
        <>
          <Line color={c.wrong}>{error}</Line>
          <Button
            label="إعادة المحاولة"
            disabled={busy}
            press={() => commit(retry.current)}
          />
        </>
      ) : state === undefined ? (
        <Line>جارٍ تجهيز اللوحة</Line>
      ) : state === null ? (
        <>
          <Rules />
          <Button
            primary
            label="ابدأ من الخانة ١"
            disabled={busy}
            press={() => commit(startSnake(excluded))}
          />
          <SnakeMotion
            position={1}
            move={null}
            reduced={reduced}
            onDone={finish}
          />
        </>
      ) : (
        <>
          {moving ? (
            <Line bold>تتحرّك القطعة…</Line>
          ) : state.last ? (
            <Heading
              text={message}
              label={message}
              color={state.last.kind === "stay" ? c.wrong : c.sea}
            />
          ) : (
            <Line bold>
              {"الخانة " +
                d(state.position) +
                " من ٣٦   ·   السؤال " +
                d(state.turns + 1)}
            </Line>
          )}
          {(!answering || rules) && (
            <SnakeMotion
              position={state.position}
              move={moving ? state.last : null}
              reduced={reduced}
              onStep={() => cue("move")}
              onTransfer={(kind) =>
                cue(kind === "ladder" ? "special" : "slide")
              }
              onDone={finish}
            />
          )}
          {!moving && (
            <>
              {rules ? (
                <>
                  <Rules />
                  <Button label="العودة للسؤال" press={() => show(false)} />
                </>
              ) : (
                <>
                  {(answering || state.last?.kind === "stay") && (
                    <Card
                      key={state.card}
                      state={state}
                      disabled={busy}
                      choose={(i) => commit(answerSnake(state, i))}
                    />
                  )}
                  {answering ? (
                    <Button
                      label="اللوحة وطريقة اللعب"
                      disabled={busy}
                      press={() => show(true)}
                    />
                  ) : state.phase === "won" ? (
                    <>
                      <Line bold>
                        {"الإجابات الصحيحة " +
                          d(state.correct) +
                          " من " +
                          d(state.turns)}
                      </Line>
                      <Button
                        primary
                        label="العب من جديد"
                        disabled={busy}
                        press={() => commit(startSnake(excluded))}
                      />
                    </>
                  ) : (
                    <Button
                      primary
                      label="سؤال جديد"
                      disabled={busy}
                      press={() => commit(nextSnake(state, excluded))}
                    />
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
      <Button
        label="الرئيسية"
        disabled={busy && !error}
        press={() => {
          if (!lock.current || error) exit();
        }}
      />
      {mute}
    </ScrollView>
  );
}
