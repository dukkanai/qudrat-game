import React, { useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView, View } from "react-native";
import { useScene, type Gesture } from "../soundScene";
import { State } from "../engine";
import { Button, Line, colors as c, styles as s } from "../ui";
import { digits as d } from "../reading";
import {
  brief,
  change,
  check,
  earned,
  levels,
  type Action,
  type Boutique,
} from "./model";
import { Atelier, Closet, plum, type Controls } from "./Atelier";
import { Studio } from "./Studio";
import { Station } from "./Station";
import { readBoutique, writeBoutique } from "./storage";
import { orderFor, stockSize } from "./orders";
import { catalog } from "./catalog";

function Opening({ busy, send }: Controls) {
  const [angle, turn] = useState(0);
  return (
    <>
      <Line title color={plum} size={25}>
        اختاري اللمسة الأخيرة
      </Line>
      <Studio
        pieces={[
          { id: 1, variant: 2 },
          { id: 4, variant: 0 },
          { id: 5, variant: 0 },
          { id: 7, variant: 3 },
        ]}
        angle={angle}
        rotate={(delta) => turn((angle + delta + 360) % 360)}
      />
      <Button
        primary
        label="استلمي أول طلبية"
        disabled={busy}
        press={() => send("start")}
      />
      <View style={s.card}>
        <Line bold>
          ابدئي بأربعين تصميمًا ونسّقي إطلالة تناسب المناسبة والميزانية. افتحي
          تصميمين مع كل تسليم حتى تكتمل ٢٤٠ قطعة.
        </Line>
        <Line>
          اختاري الفئة ثم القطعة ولونها. أكملي ثلاث محطات كميّة قبل التسليم. حتى
          مع الخطأ يمكنك إكمال الطلب من الرف الأساسي مجانًا.
        </Line>
        <Line size={16}>
          الأسعار داخل اللعبة فقط. تُحفظ اختياراتك على الجهاز، ويبقى تقدّم الألعاب
          الأخرى مستقلًا.
        </Line>
      </View>
    </>
  );
}

function Visit({
  state: b,
  busy,
  send,
  reveal,
  hidden,
  toggle,
}: Controls & {
  reveal: (target: View | null) => void;
  hidden: boolean;
  toggle: () => void;
}) {
  const n = b.station,
    t = b.lessons!.tickets[n];
  const win = earned(b, n);
  const permanent = stockSize(b.index, b.extra);
  const borrowed = stockSize(b.index, b.extra, true) - permanent;
  const special = permanent < catalog.length ? catalog[permanent].name : null;
  const award = [
    "رف ترشيحات بالطابع المطلوب" +
      (borrowed ? " وإعارة " + d(borrowed) + " تصاميم حتى التسليم" : ""),
    "خصم ١٠٪ أو تبديل القطعة المطلوبة وتحديث الميزانية",
    (special ? "فتح " + special + " دائمًا و" : "") +
      "نقشة تطريز السلطان لهذه الطلبية",
  ][n];
  const alt = orderFor(b.index, true);
  return (
    <>
      <Line bold color={plum}>
        {"المحطة " + d(n + 1) + " من ٣ · " + levels[n]}
      </Line>
      {t.choice === null ? (
        <>
          <Line>{"عند الصواب · " + award}</Line>
          {n === 2 && (
            <Line size={16}>
              وسام الإتقان لأول حل صحيح مستقل لهذا السؤال في البوتيك، إن لم يسبق
              عرضه في التدريب. الشرح يمنحك فرصة التعلّم والميزة دون الوسام.
            </Line>
          )}
        </>
      ) : (
        <View style={s.card}>
          <Line bold color={win ? c.sea : c.ink}>
            {win
              ? award
              : "تابعي مجانًا من الرف الأساسي. ميزانيتك واختياراتك محفوظة."}
          </Line>
          {n === 2 && win && (
            <Line>
              {b.badges.includes(t.id) && !t.assisted
                ? "وسام هذا السؤال محفوظ مرة واحدة في البوتيك."
                : "لم يُضَف وسام مستقل لهذه المحاولة."}
            </Line>
          )}
        </View>
      )}
      <Station
        ticket={t}
        disabled={busy}
        answer={(choice) => send({ choice })}
        reveal={reveal}
        hidden={hidden}
        help={t.assisted ? toggle : () => send("help")}
      />
      {t.choice !== null &&
        (n === 1 && win ? (
          <View style={s.card}>
            <Line title>اختاري ميزة واحدة</Line>
            <Line>
              {"عند التبديل تُطلب " +
                catalog[alt.required].name +
                " وتصبح الميزانية " +
                d(alt.budget) +
                " ريالًا."}
            </Line>
            <Line size={16}>
              نخصم ١٠٪ من الإجمالي ونحذف كسور الريال من مبلغ الخصم.
            </Line>
            <Button
              primary
              label="خصم ١٠٪"
              press={() => send("discount")}
              disabled={busy}
            />
            <Button
              label="تبديل القطعة المطلوبة"
              press={() => send("swap")}
              disabled={busy}
            />
          </View>
        ) : (
          <Button
            primary
            label={win ? "العودة للتنسيق" : "متابعة مجانًا"}
            press={() => send("continue")}
            disabled={busy}
          />
        ))}
    </>
  );
}
function Receipt({ state: b, busy, send }: Controls) {
  const o = brief(b);
  const permanent = stockSize(b.index + 1, b.extra + Number(earned(b, 2)));
  return (
    <>
      <View style={[s.hero, { backgroundColor: plum }]}>
        <Line title color="white" size={25}>
          تم تسليم الطلبية!
        </Line>
        <Line color={c.gold}>
          {o.title + " · وفّرتِ " + d(o.budget - check(b).total) + " ريالًا"}
        </Line>
        <Line color="white">
          {"أصبحت لديك " +
            d(permanent) +
            " قطعة دائمة و" +
            d(b.badges.length) +
            " من أوسمة الإتقان."}
        </Line>
      </View>
      <Button
        primary
        label="استلمي الطلبية التالية"
        disabled={busy}
        press={() => send("start")}
      />
      {b.looks.map((look, i) => (
        <Studio
          key={i}
          pieces={look}
          angle={b.angle}
          rotate={(rotate) => send({ rotate })}
        />
      ))}
    </>
  );
}
type Props = {
  solo: State;
  mute: React.ReactNode;
  exit: () => void;
};
// Compare committed states so a retried write sounds exactly like the first try.
function gesture(before: Boutique, after: Boutique): Gesture | null {
  if (before.angle !== after.angle) return "move";
  if (before.page === "welcome" || before.page === "receipt") return "start";
  if (after.page === "receipt") return "win";
  if (after.page === "station") {
    if (before.page !== "station") return "slide";
    if (after.lessons!.tickets[after.station].choice === null) return null;
    return earned(after, after.station) ? "gain" : "miss";
  }
  if (before.closet !== after.closet || before.benefit !== after.benefit)
    return "special";
  return before.looks !== after.looks ? "move" : "slide";
}

export function BoutiqueScreen({ solo, mute, exit }: Props) {
  const [state, set] = useState<Boutique>();
  const [busy, mark] = useState(false);
  const [error, fail] = useState("");
  const arranging = state?.page === "design" || state?.page === "closet";
  const cue = useScene(
    "boutique",
    arranging && !error ? ([0, 1, 2, 2] as const)[state.station] : null,
  );
  const lock = useRef(false),
    alive = useRef(false);
  const current = useRef<Boutique | undefined>(undefined);
  const retry = useRef<Boutique | undefined>(undefined);
  const scroll = useRef<ScrollView>(null);
  const panel = useRef<View>(null);
  const panelY = useRef(0);
  const [hidden, hideHelp] = useState(false);
  // Measure after the new layout. Folding the order changes the studio's
  // position without changing its size, so its onLayout might not fire.
  function reveal(target: View | null) {
    if (!panel.current || !target) return;
    target.measureLayout?.(panel.current, (_, y) => {
      if (panel.current && alive.current)
        scroll.current?.scrollTo({
          y: Math.max(0, panelY.current + y - 12),
          animated: false,
        });
    });
  }
  const delay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    alive.current = true;
    void persist();
    return () => {
      alive.current = false;
      clearTimeout(delay.current);
    };
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (error) exit();
      else if (!lock.current) {
        if (
          state?.page === "station" &&
          !hidden &&
          state.lessons!.tickets[state.station].assisted &&
          state.lessons!.tickets[state.station].choice === null
        )
          hideHelp(true);
        else if (state?.page === "closet") send("back");
        else exit();
      }
      return true;
    });
    return () => back.remove();
  });
  function unlock() {
    lock.current = false;
    mark(false);
  }
  // Don't publish wardrobe edits, answer feedback or rewards before storage.
  async function persist(next?: Boutique) {
    if (lock.current || state !== current.current) return;
    lock.current = true;
    retry.current = next;
    mark(true);
    fail("");
    const wait = setTimeout(() => {
      if (alive.current)
        fail(
          "تأخر التخزين. يمكنك الرجوع إلى الألعاب ثم فتح البوتيك للتحقق من آخر تغيير.",
        );
    }, 6000);
    let saved: Boutique;
    try {
      if (next) {
        await writeBoutique(next);
        saved = next;
      } else saved = await readBoutique();
    } catch {
      if (alive.current) {
        fail(
          next
            ? "لم يُحفظ التغيير. أعيدي المحاولة لحفظه مرة واحدة."
            : "تعذّرت استعادة البوتيك. لم نستبدل بياناتك.",
        );
        unlock();
      }
      return;
    } finally {
      clearTimeout(wait);
    }
    if (!alive.current) return;
    retry.current = undefined;
    const previous = current.current;
    current.current = saved;
    set(saved);
    fail("");
    const answered =
      previous?.page === "station" &&
      saved.page === "station" &&
      previous.lessons!.tickets[previous.station].choice === null &&
      saved.lessons!.tickets[saved.station].choice !== null;
    const switched = previous && previous.page !== saved.page;
    if (switched || answered) {
      hideHelp(false);
      scroll.current?.scrollTo({ y: 0, animated: false });
      delay.current = setTimeout(unlock, 350);
    } else {
      unlock();
    }
    const event = previous && gesture(previous, saved);
    if (event) cue(event);
  }
  function send(action: Action) {
    if (!state || lock.current || state !== current.current || retry.current)
      return;
    const next = change(state, action, solo);
    if (next !== state) void persist(next);
  }
  const props = state && { state, send, busy };
  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={[s.body, { backgroundColor: "#FBF1ED" }]}
    >
      <Line title color={plum} size={27}>
        بوتيك اللمسة
      </Line>
      {error ? (
        <>
          <Line color={c.wrong}>{error}</Line>
          <Button
            label="إعادة المحاولة"
            disabled={busy}
            press={() => persist(retry.current)}
          />
        </>
      ) : !props ? (
        <Line>جارٍ تجهيز البوتيك</Line>
      ) : (
        <View
          ref={panel}
          collapsable={false}
          onLayout={(e) => {
            panelY.current = e.nativeEvent.layout.y;
          }}
          pointerEvents={busy ? "none" : "auto"}
          style={{ gap: 12 }}
        >
          {props.state.page === "welcome" ? (
            <Opening {...props} />
          ) : props.state.page === "design" ? (
            <Atelier {...props} reveal={reveal} />
          ) : props.state.page === "closet" ? (
            <Closet {...props} />
          ) : props.state.page === "station" ? (
            <Visit
              {...props}
              reveal={reveal}
              hidden={hidden}
              toggle={() => hideHelp(!hidden)}
            />
          ) : (
            <Receipt {...props} />
          )}
        </View>
      )}
      <Button
        label="الرئيسية"
        disabled={busy && !error}
        press={() => {
          if (error || !lock.current) exit();
        }}
      />
      {mute}
    </ScrollView>
  );
}
