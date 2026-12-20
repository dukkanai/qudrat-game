import { GamePressable } from "../TapGuard";
import React, { useLayoutEffect, useRef, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { Button, Line, colors as c, styles as s } from "../ui";
import { digits as d } from "../reading";
import { catalog, variants, styles, type Slot } from "./catalog";
import {
  allowance,
  brief,
  canReuse,
  check,
  earned,
  labels,
  levels,
  sameLook,
  selected,
  stock,
  type Action,
  type Boutique,
} from "./model";
import { Studio, Thumbnail } from "./Studio";
import { stockSize, type Piece } from "./orders";

export type Controls = {
  state: Boutique;
  send: (a: Action) => void;
  busy: boolean;
};
export const plum = "#542C46";
const wrap = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  direction: "rtl",
} as const;
const money = (n: number) => d(n) + " ر.س";
const size = 4;
function Pager({
  page,
  count,
  go,
}: {
  page: number;
  count: number;
  go: (p: number) => void;
}) {
  if (count <= size) return null;
  return (
    <View style={wrap}>
      {page > 0 && <Button label="السابق" press={() => go(page - 1)} />}
      {count > (page + 1) * size && (
        <Button label="المزيد" press={() => go(page + 1)} />
      )}
    </View>
  );
}

function Tool({
  label,
  press,
  chosen = false,
  variant,
}: {
  label: string;
  press: () => void;
  chosen?: boolean;
  variant?: number;
}) {
  return (
    <GamePressable
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: chosen }}
      style={({ pressed }) => ({
        padding: 10,
        minHeight: 46,
        justifyContent: "center",
        maxWidth: "100%",
        borderWidth: 1,
        borderRadius: 14,
        backgroundColor: chosen ? plum : pressed ? "#FFDBCA" : "white",
        borderColor: plum,
      })}
    >
      {variant !== undefined && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            backgroundColor: variants[variant].color,
            height: 17,
            borderRadius: 5,
            borderColor: "#9B8791",
            borderWidth: 1,
            flexDirection: "row",
            justifyContent: "space-evenly",
            alignItems: "center",
          }}
        >
          {(variant === 12 || variant % 4 >= 2) &&
            [0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={
                  variant === 12
                    ? {
                        width: 8,
                        height: 8,
                        transform: [{ rotate: "45deg" }],
                        borderWidth: 2,
                        borderColor: "#FFDB83",
                      }
                    : variant % 4 === 3
                      ? {
                          width: 5,
                          height: 5,
                          borderRadius: 3,
                          backgroundColor:
                            variant === 3 ? "#935639" : "#FFF5DF",
                        }
                      : {
                          width: 3,
                          height: 15,
                          backgroundColor: "#FFF5DF",
                          opacity: 0.6,
                        }
                }
              />
            ))}
        </View>
      )}
      <Line size={16} color={chosen ? "white" : plum} bold>
        {label}
      </Line>
    </GamePressable>
  );
}
function Rack({ state: b, send, busy }: Controls) {
  const [page, go] = useState(0);
  const [guided, guide] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const o = brief(b),
    item = selected(b);
  const paired = b.looks[1 - b.active]?.find(
    (p) => catalog[p.id].slot === o.shared,
  );
  const required = b.active === 0 ? o.required : undefined;
  const items = catalog
    .slice(0, stock(b))
    .filter(
      (i) => i.slot === b.slot && (!guided || o.styles.includes(i.style)),
    );
  const pin =
    required !== undefined && catalog[required].slot === b.slot
      ? required
      : paired?.id;
  items.sort((a, b) => Number(b.id === pin) - Number(a.id === pin));
  const permanent = stockSize(b.index, b.extra + Number(earned(b, 2)));
  return (
    <>
      <View style={wrap}>
        {o.slots[b.active].map((slot) => (
          <Tool
            key={slot}
            label={
              labels[slot] +
              (b.looks[b.active].some((p) => catalog[p.id].slot === slot)
                ? " ✓"
                : "")
            }
            chosen={b.slot === slot}
            press={() => send({ slot })}
          />
        ))}
      </View>
      {earned(b, 0) && (
        <Tool
          label={guided ? "عرض الرف الكامل" : "رف الترشيحات · الطابع المناسب"}
          chosen={guided}
          press={() => {
            guide(!guided);
            go(0);
          }}
        />
      )}
      <View style={wrap}>
        {items.slice(page * size, (page + 1) * size).map((i) => {
          const chosen = item?.id === i.id;
          const tag =
            i.id === required
              ? "المطلوبة"
              : i.id === paired?.id
                ? "المشتركة"
                : i.id >= permanent
                  ? "إعارة للطلبية"
                  : chosen
                    ? "مختارة"
                    : "";
          const meta = styles[i.style] + " · " + money(i.price);
          return (
            <GamePressable
              key={i.id}
              disabled={busy}
              onPress={() => send({ pick: i.id })}
              accessibilityRole="button"
              accessibilityLabel={[i.name, meta, tag]
                .filter(Boolean)
                .join("، ")}
              accessibilityState={{ selected: chosen }}
              style={({ pressed }) => ({
                width: width / fontScale < 292 ? "100%" : "48%",
                alignItems: "center",
                justifyContent: "center",
                padding: 8,
                gap: 3,
                borderWidth: 2,
                borderRadius: 18,
                backgroundColor: pressed
                  ? "#FFE6CB"
                  : chosen
                    ? "#FFEEE1"
                    : "white",
                borderColor: chosen ? plum : "#E9DCE2",
              })}
            >
              <Thumbnail id={i.id} variant={chosen ? item.variant : 0} />
              <Line size={16} bold color={plum}>
                {i.name}
              </Line>
              <Line size={15}>{meta}</Line>
              {!!tag && (
                <Line size={15} bold color={c.sea}>
                  {tag}
                </Line>
              )}
            </GamePressable>
          );
        })}
      </View>
      <Pager page={page} count={items.length} go={go} />
      {item && (
        <View style={s.card}>
          <Line bold color={plum}>
            {catalog[item.id].name + " · " + variants[item.variant].name}
          </Line>
          <View style={wrap}>
            {variants.slice(0, allowance(b)).map((v, color) => (
              <Tool
                key={color}
                label={v.name}
                chosen={item.variant === color}
                variant={color}
                press={() => send({ color })}
              />
            ))}
          </View>
          <Button
            label="إزالة القطعة"
            press={() => send("remove")}
            disabled={busy}
          />
        </View>
      )}
    </>
  );
}
function Summary({ look }: { look: Piece[] }) {
  return (
    <Line size={16}>
      {look
        .map((p) => catalog[p.id].name + " · " + variants[p.variant].name)
        .join("\n")}
    </Line>
  );
}
export function Closet({ state: b, send, busy }: Controls) {
  const [offset, setOffset] = useState(0);
  const [deleting, confirm] = useState(-1);
  const page = Math.min(
    offset,
    Math.max(0, Math.ceil(b.closet.length / size) - 1),
  );
  return (
    <>
      <Line title size={26} color={plum}>
        خزانتي
      </Line>
      <Line>
        استعملي طقمًا مكان الطقم الحالي، ثم عدّليه ليتوافق مع الطلبية. يبقى الأصل
        في الخزانة.
      </Line>
      <Button
        primary
        label="العودة للتنسيق"
        press={() => send("back")}
        disabled={busy}
      />
      {!b.closet.length && (
        <Line>خزانتك فارغة. أكملي فئات الطقم ثم احفظيه هنا.</Line>
      )}
      {b.closet.slice(page * size, (page + 1) * size).map((look, n) => {
        const i = page * size + n;
        return (
          <View key={i} style={s.card}>
            <Line title>{"طقم " + d(i + 1)}</Line>
            <View style={wrap}>
              {look.map((p) => (
                <Thumbnail key={p.id} {...p} size={52} />
              ))}
            </View>
            <Summary look={look} />
            {canReuse(b, look) ? (
              <Button
                primary
                label={"استخدمي الطقم " + d(i + 1)}
                disabled={busy}
                press={() => send({ reuse: i })}
              />
            ) : (
              <Line>
                يحتاج فئات مختلفة أو قطعة أو نقشًا لم يُفتح في هذه الطلبية.
              </Line>
            )}
            <Button
              label={deleting === i ? "تأكيد حذف الطقم" : "حذف الطقم"}
              disabled={busy}
              press={() => {
                if (deleting === i) {
                  send({ forget: i });
                  confirm(-1);
                } else confirm(i);
              }}
            />
          </View>
        );
      })}
      <Pager
        count={b.closet.length}
        page={page}
        go={(n) => {
          confirm(-1);
          setOffset(n);
        }}
      />
    </>
  );
}

export function Atelier(
  props: Controls & { reveal: (target: View | null) => void },
) {
  const { state: b, send, busy } = props;
  const o = brief(b),
    look = b.looks[b.active];
  const test = check(b);
  const saved = b.closet.some((x) => sameLook(x, look));
  const picked = selected(b);
  const full = look.length === o.slots[b.active].length;
  const [details, expand] = useState(true);
  const studio = useRef<View>(null);
  const summary = useRef<View>(null);
  const previous = useRef(b.looks);
  useLayoutEffect(() => {
    if (previous.current !== b.looks) props.reveal(studio.current);
    previous.current = b.looks;
  }, [b.looks, props.reveal]);
  return (
    <>
      <View style={[s.hero, { backgroundColor: plum, padding: 16, gap: 8 }]}>
        <Line title size={22} color="white">
          {o.title}
        </Line>
        <Line bold color={c.gold}>
          {money(test.total) +
            " من " +
            money(o.budget) +
            (b.benefit === "discount" ? " بعد خصم ١٠٪" : "")}
        </Line>
        <Line size={16} color="white">
          {"طلبية " +
            d(b.index + 1) +
            "   ·   " +
            d(stock(b)) +
            " تصميمًا متاحًا   ·   " +
            d(b.badges.length) +
            " من أوسمة الإتقان"}
        </Line>
        {details &&
          o.rules.map((rule) => (
            <Line key={rule} color="white" size={16}>
              {"• " + rule}
            </Line>
          ))}
        {!!b.closet.length && (
          <Tool label="اختيار من خزانتي" press={() => send("closet")} />
        )}
        <Tool
          label={details ? "طيّ شروط الطلبية" : "عرض شروط الطلبية"}
          press={() => expand(!details)}
        />
      </View>
      {b.station < 3 && (
        <Button
          primary
          label={
            "المحطة " +
            d(b.station + 1) +
            " · " +
            levels[b.station] +
            " · " +
            ["فتح الرف", "خصم أو تبديل", "قطعة ونقشة"][b.station]
          }
          disabled={busy}
          press={() => send("quiz")}
        />
      )}
      {o.shared && (
        <View style={wrap}>
          {["الطقم الأول", "الطقم الثاني"].map((x, active) => (
            <Tool
              key={x}
              chosen={active === b.active}
              label={x}
              press={() => send({ active })}
            />
          ))}
        </View>
      )}
      <View ref={studio} collapsable={false}>
        <Studio
          pieces={look}
          angle={b.angle}
          rotate={(rotate) => send({ rotate })}
        />
        {picked && (
          <Line size={16} color={plum} bold>
            {catalog[picked.id].name +
              " · " +
              variants[picked.variant].name +
              " · " +
              money(test.total) +
              " من " +
              money(o.budget)}
          </Line>
        )}
        {test.total > o.budget && (
          <Line size={16} color={c.wrong} bold>
            {"فوق الميزانية بـ" + money(test.total - o.budget)}
          </Line>
        )}
        {b.station === 3 && test.ok && (
          <Button
            label="راجعي الطلبية"
            disabled={busy}
            press={() => props.reveal(summary.current)}
          />
        )}
      </View>
      <Rack key={b.active + "-" + b.slot} {...props} />
      <View style={s.card} ref={summary} collapsable={false}>
        <Line title>اختياراتك</Line>
        {look.length > 0 && <Summary look={look} />}
        {!full && (
          <Line>
            {"أضيفي " +
              o.slots[b.active]
                .filter(
                  (slot) => !look.some((p) => catalog[p.id].slot === slot),
                )
                .map((x) => labels[x])
                .join("، ")}
          </Line>
        )}
        {full &&
          (saved ? (
            <Line>الطقم محفوظ في خزانتك.</Line>
          ) : b.closet.length >= 60 ? (
            <Line>اكتملت الخزانة. احذفي طقمًا لإضافة آخر.</Line>
          ) : (
            <Button
              label="حفظ الطقم"
              disabled={busy}
              press={() => send("save")}
            />
          ))}
        <Button label="خزانتي" disabled={busy} press={() => send("closet")} />
      </View>
      {test.errors.map((e) => (
        <Line key={e} size={16} color={c.wrong}>
          {e}
        </Line>
      ))}
      {b.station < 3 ? (
        <Button
          label="أكملي المحطات"
          disabled={busy}
          press={() => send("quiz")}
        />
      ) : test.ok ? (
        <Button
          primary
          label="تسليم الطلبية"
          disabled={busy}
          press={() => send("deliver")}
        />
      ) : (
        <Line bold>عدّلي التنسيق لتسليم الطلبية.</Line>
      )}
    </>
  );
}
