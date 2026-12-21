import React, { useContext, useEffect, useRef, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { State } from "./engine";
import { useScene } from "./soundScene";
import { KiteScene } from "./KiteScene";
import { KiteCard } from "./KiteCard";
import { readKite, writeKite } from "./kiteStorage";
import {
  boosted,
  canPeek,
  Kite,
  KiteAction,
  kiteQuestion,
  kiteStep,
  remaining,
  Wind,
} from "./kiteEngine";
import { Button, colors as c, Line, ReducedMotion, styles as s } from "./ui";
import { digits as d } from "./reading";

const direction = (w: Wind) => (w === "up" ? "صاعدة" : "هابطة");
const record = (n: number | null) =>
  n === null ? "لم تفز بعد" : d(n) + " هبّات";

function outcome(k: Kite) {
  if (!k.last) return "أوصل الطائرة إلى راية ١٤ مترًا في خمس هبّات.";
  const i = k.moves.length - 1;
  const delta = k.height - k.last.from;
  const change =
    delta === 0
      ? "بقيت عند الصفر"
      : (delta > 0 ? "ارتفعت " : "هبطت ") + d(Math.abs(delta)) + " م";
  const cause = k.last.protected
    ? "صدّ الواقي جزءًا من الهبوط"
    : k.moves[i] === "release"
      ? "أرخيت الخيط"
      : k.winds[i] === "down"
        ? "شددت الخيط فاستعادت الطائرة زاويتها"
        : "شددت الخيط";
  return direction(k.winds[i]) + " · " + cause + "، " + change + ".";
}

type Controls = { k: Kite; send: (a: KiteAction) => void; disabled: boolean };
function Decisions({ k, send, disabled }: Controls) {
  const { width, fontScale } = useWindowDimensions();
  const hasDown = remaining(k).down > 0;
  const armed = k.shield === "armed" && hasDown;
  return (
    <>
      {k.preview === "ready" && canPeek(k) && (
        <Button
          label="عاين الهبّة المقبلة"
          disabled={disabled}
          press={() => send("peek")}
        />
      )}
      {k.preview === "shown" && (
        <Line title color={c.sea}>
          {"الهَبّة المقبلة " + direction(k.winds[k.moves.length])}
        </Line>
      )}
      {(armed || (k.shield === "ready" && hasDown)) && (
        <>
          <Button
            label={armed ? "الواقي مفعّل · أوقفه" : "فعّل الواقي"}
            disabled={disabled}
            press={() => send("toggle")}
          />
          <Line size={16}>
            {armed
              ? "يعمل مرة عند الإرخاء مع الهابطة فقط. يبقى مفعّلًا مع الشدّ أو الصعود."
              : "فعّله قبل الإرخاء لتقليل الهبوط من ٤ م إلى ٢ م مرة واحدة."}
          </Line>
        </>
      )}
      <View
        style={{
          flexDirection: width / fontScale < 315 ? "column" : "row",
          gap: 10,
        }}
      >
        <View
          style={{
            flexGrow: 1,
            flexBasis: width / fontScale < 315 ? "auto" : 0,
            minHeight: 56,
          }}
        >
          <Button
            primary
            label="أرخِ الخيط"
            disabled={disabled}
            press={() => send("release")}
          />
        </View>
        <View
          style={{
            flexGrow: 1,
            flexBasis: width / fontScale < 315 ? "auto" : 0,
            minHeight: 56,
          }}
        >
          <Button
            primary
            label="شُدّ الخيط"
            disabled={disabled}
            press={() => send("tighten")}
          />
        </View>
      </View>
      <View style={s.card}>
        <Line bold>
          {"الإرخاء · صعود ٥ م مع الصاعدة، وهبوط " +
            (armed ? "٢ م بالواقي" : "٤ م") +
            " مع الهابطة."}
        </Line>
        <Line bold>الشدّ · صعود متر مع الصاعدة، و٣ م مع الهابطة.</Line>
        <Line size={16} color={c.muted}>
          عند الهبوط، يغيّر الشدّ زاوية الطائرة لتستفيد من الريح الأفقية. لا تنزل
          تحت الصفر.
        </Line>
      </View>
    </>
  );
}
function Result({ k, send, disabled }: Controls) {
  return (
    <>
      <Line title color={k.phase === "won" ? c.sea : c.wrong} size={24}>
        {k.phase === "won" ? "بلغت الراية!" : "انتهت الهبّات قبل الراية"}
      </Line>
      <Line>
        {k.practice
          ? "تدريب بلا تسجيل"
          : boosted(k)
            ? "رحلة معزّزة"
            : "رحلة عادية"}
      </Line>
      <View style={s.card}>
        <Line bold>أقل عدد هبّات للفوز</Line>
        <Line>{"عادي · " + record(k.best)}</Line>
        <Line>{"معزّز · " + record(k.boostedBest)}</Line>
        <Line size={16}>تُحسب الرحلة معزّزة عند كشف هبّة أو صدّ هبوط.</Line>
        <Line size={16}>
          أنهِ جولة أسئلة. قد تظهر بطاقة في رحلة جديدة بعد هبّتين إذا بقيت هبّة
          هابطة.
        </Line>
      </View>
      <Button
        primary
        label="رياح جديدة"
        disabled={disabled}
        press={() => send("new")}
      />
      <Button
        label="نفس الرياح · تدريب بلا تسجيل"
        disabled={disabled}
        press={() => send("replay")}
      />
    </>
  );
}

type Props = {
  solo: State;
  mute: React.ReactNode;
  exit: () => void;
};
// Tension depends only on visible progress, never on an unrevealed gust.
function tension(k: Kite) {
  if (k.height >= 10 || k.moves.length === k.winds.length - 1) return 2;
  if (k.height >= 5 || k.moves.length >= 2) return 1;
  return 0;
}

export function KiteScreen({ solo, mute, exit }: Props) {
  const reduced = useContext(ReducedMotion);
  const scroll = useRef<ScrollView>(null);
  const [k, set] = useState<Kite>();
  const latest = useRef<Kite | undefined>(undefined);
  const locked = useRef(false);
  const [busy, mark] = useState(false);
  const [moving, animate] = useState(false);
  const [error, fail] = useState("");
  const cue = useScene(
    "kite",
    k?.phase === "play" && !busy && !error ? tension(k) : null,
  );
  const pending = useRef<{ next: Kite; action: KiteAction } | undefined>(
    undefined,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    void save();
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  function unlock() {
    locked.current = false;
    mark(false);
  }
  function landed() {
    animate(false);
    const phase = latest.current?.phase;
    if (phase === "won") cue("win");
    if (phase === "lost") cue("loss");
    if (reduced) timer.current = setTimeout(unlock, 400);
    else unlock();
  }
  async function save(change?: { next: Kite; action: KiteAction }) {
    if (locked.current) return;
    locked.current = true;
    pending.current = change;
    mark(true);
    fail("");
    const wait = setTimeout(() => {
      if (alive.current) fail("تأخّر الحفظ. عند العودة ستجد آخر قرار محفوظ.");
    }, 6000);
    let saved: Kite;
    try {
      if (change) {
        await writeKite(change.next);
        saved = change.next;
      } else saved = await readKite(solo);
    } catch {
      clearTimeout(wait);
      if (alive.current) {
        fail(
          change
            ? "تعذّر حفظ الحركة. أعد المحاولة لحفظ القرار نفسه."
            : "تعذّرت قراءة رحلة الطائرة أو تجهيزها.",
        );
        unlock();
      }
      return;
    }
    clearTimeout(wait);
    if (!alive.current) return;
    fail("");
    pending.current = undefined;
    latest.current = saved;
    set(saved);
    const action = change?.action;
    if (action !== "toggle" && action !== "peek")
      scroll.current?.scrollTo({ y: 0, animated: false });
    // Only animate committed moves. Cold starts always display the final position.
    if (action === "release" || action === "tighten") {
      if (!reduced || (saved.phase !== "won" && saved.phase !== "lost")) {
        if (action === "tighten") cue("move");
        else if (saved.last?.protected) cue("special");
        else if (saved.height > (saved.last?.from ?? 0)) cue("slide");
        else cue("miss");
      }
      if (reduced) landed();
      else animate(true);
      return;
    }
    if (!change) {
      unlock();
      return;
    }
    timer.current = setTimeout(unlock, 350);
    if (saved.phase === "feedback")
      cue(saved.choice === kiteQuestion(saved)?.answer ? "gain" : "miss");
    else if (action === "peek" || action === "toggle") cue("special");
    else if (saved.phase === "play") cue("start");
  }
  function send(action: KiteAction) {
    if (!k || k !== latest.current || locked.current || pending.current) return;
    const next = kiteStep(k, action, solo);
    if (next !== k) void save({ next, action });
  }
  const i = (k?.moves.length ?? 0) - 1;
  const left = k && remaining(k);
  return (
    <>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
      >
        <View style={{ gap: 10 }}>
          <Line title size={25}>
            خيط الريح
          </Line>
          {error ? (
            <>
              <Line color={c.wrong}>{error}</Line>
              <Button
                label="إعادة المحاولة"
                disabled={busy}
                press={() => save(pending.current)}
              />
            </>
          ) : !k || !left ? (
            <Line>جارٍ تجهيز الطائرة</Line>
          ) : (
            <>
              <View
                style={{
                  backgroundColor: c.ink,
                  borderRadius: 16,
                  padding: 12,
                  gap: 4,
                }}
              >
                <Line color={c.gold} bold size={21}>
                  {(k.practice ? "تدريب · " : "") +
                    d(k.height) +
                    " م  ·  الراية ١٤ م"}
                </Line>
                <Line color="white" size={16}>
                  {"المتبقّي · صاعدة " + d(left.up) + "   هابطة " + d(left.down)}
                </Line>
              </View>
              {(moving || !["question", "feedback"].includes(k.phase)) && (
                <>
                  <KiteScene
                    from={k.last?.from ?? 0}
                    height={k.height}
                    action={k.moves[i] ?? "release"}
                    wind={k.winds[i] ?? "up"}
                    moving={moving}
                    reduced={reduced}
                    onDone={landed}
                  />
                  <Line bold>{outcome(k)}</Line>
                </>
              )}
              {moving ? (
                <Line>الطائرة تتحرّك…</Line>
              ) : k.phase === "play" ? (
                <Decisions k={k} send={send} disabled={busy} />
              ) : k.phase === "won" || k.phase === "lost" ? (
                <Result k={k} send={send} disabled={busy} />
              ) : (
                <KiteCard solo={solo} k={k} send={send} disabled={busy} />
              )}
            </>
          )}
          <Button
            label="الرئيسية"
            disabled={busy}
            press={() => {
              if (!locked.current) exit();
            }}
          />
        </View>
      </ScrollView>
      {/* Keep audio reachable while the gust replaces the decision controls. */}
      <ScrollView
        style={{ flexGrow: 0, maxHeight: "30%" }}
        contentContainerStyle={[s.body, { paddingVertical: 6 }]}
        bounces={false}
      >
        {mute}
      </ScrollView>
    </>
  );
}
