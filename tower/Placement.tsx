import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Platform,
  Text,
  View,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { GamePressable } from "../TapGuard";
import { Heading } from "../Round";
import { digits as d } from "../reading";
import { Button, colors as c, Line } from "../ui";
import { candidate, limits, STEP, type Tower, type TowerAction } from "./game";
import type { Balance } from "./physics";
import { weights } from "./Challenge";

const side = (direction: number) => (direction > 0 ? "اليمين" : "اليسار");
export function jointName(balance: Balance) {
  return balance.joint === 0 ? "القاعدة" : "القطعة رقم " + d(balance.joint);
}

function advice(balance: Balance) {
  const where = balance.direction > 0 ? "يمينًا" : "يسارًا";
  if (balance.status === "falling")
    return "ستسقط " + where + " من فوق " + jointName(balance);
  if (balance.status === "warning")
    return "انتبه للميل " + where + " عند " + jointName(balance);
  return "موضع متّزن";
}

function Arrow({
  right,
  disabled,
  press,
}: {
  right: boolean;
  disabled: boolean;
  press: () => void;
}) {
  const label = right ? "يمين" : "يسار";
  return (
    <GamePressable
      accessibilityRole="button"
      accessibilityLanguage="ar-SA"
      accessibilityLabel={label}
      accessibilityHint={"حرّك القطعة خطوة إلى " + side(right ? 1 : -1)}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={press}
      style={({ pressed }) => [
        s.arrow,
        {
          flexDirection: right ? "row-reverse" : "row",
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <View
        style={[
          s.chevron,
          { transform: [{ rotate: right ? "45deg" : "-135deg" }] },
        ]}
      />
      <Text style={s.label}>{label}</Text>
    </GamePressable>
  );
}

export function Placement({
  game,
  balance,
  busy,
  send,
  focus = true,
}: {
  game: Tower;
  balance: Balance;
  busy: boolean;
  send: (action: TowerAction) => void;
  focus?: boolean;
}) {
  const { min, max } = limits(game);
  const { width, fontScale } = useWindowDimensions();
  const anchor = (max + min) / 2;
  const offset = (game.x - anchor) / STEP;
  const description =
    offset === 0
      ? "في المنتصف"
      : "نحو " +
        side(offset) +
        " بمقدار " +
        d(Math.abs(offset)) +
        " من " +
        d((max - anchor) / STEP);
  const [ink, paper] =
    balance.status === "stable"
      ? [c.sea, "#D5F6EC"]
      : balance.status === "warning"
        ? ["#774005", "#FFEAB9"]
        : [c.wrong, "#FFE0DD"];
  const mass = weights[candidate(game).mass];
  const title = "كسبت قطعة " + mass;
  const wide = width / fontScale >= 235;
  const message = advice(balance);
  const announcement = "الموضع " + description + ". " + message;
  const previous = useRef(game.x);
  useEffect(() => {
    if (previous.current !== game.x && Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(announcement);
    previous.current = game.x;
  }, [game.x, announcement]);
  return (
    <>
      <Heading
        focus={focus}
        text={title}
        label={"إجابة صحيحة. " + title + ". حرّك القطعة ثم ضعها."}
      />
      <View
        style={[s.notice, { backgroundColor: paper }]}
        accessible
        accessibilityLanguage="ar-SA"
        accessibilityLiveRegion="polite"
        accessibilityLabel={announcement}
      >
        <Line color={ink} size={17} bold>
          {message}
        </Line>
        <Line size={15} color={ink}>
          {"الموضع " + description}
        </Line>
        <View style={s.ruler}>
          {Array.from({ length: 1 + (max - min) / STEP }, (_, i) => {
            const x = min + STEP * i;
            return (
              <View
                key={i}
                style={{
                  backgroundColor: ink,
                  borderRadius: 4,
                  width: game.x === x ? 10 : 3,
                  height: game.x === x ? 16 : x === anchor ? 12 : 7,
                  opacity: game.x === x ? 1 : 0.45,
                }}
              />
            );
          })}
        </View>
      </View>
      <View
        style={{
          direction: "ltr",
          flexDirection: wide ? "row" : "column",
          gap: 10,
        }}
      >
        <Arrow
          right={false}
          disabled={game.x <= min}
          press={() => send({ x: game.x - STEP })}
        />
        <Arrow
          right
          disabled={game.x >= max}
          press={() => send({ x: game.x + STEP })}
        />
      </View>
      <Button
        primary
        tone={balance.status === "falling" ? "no" : undefined}
        label="ضع القطعة"
        hint={message}
        disabled={busy}
        press={() => send("place")}
      />
      <Line size={16} color={c.muted}>
        {game.blocks.length === 0
          ? "حرّك القطعة الشفافة واختر موضعها فوق القاعدة."
          : "جرّب الجهة المقابلة للميل. كلما زاد وزن القطعة زاد أثرها في الاتزان."}
      </Line>
    </>
  );
}
const s = StyleSheet.create({
  notice: { padding: 12, borderRadius: 16, gap: 4 },
  ruler: {
    direction: "ltr",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    marginHorizontal: 6,
  },
  arrow: {
    flexGrow: 1,
    flexBasis: "auto",
    borderRadius: 16,
    minHeight: 52,
    backgroundColor: c.ink,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chevron: {
    height: 11,
    width: 11,
    borderTopWidth: 3,
    borderEndWidth: 3,
    borderColor: c.gold,
  },
  label: {
    fontSize: 18,
    fontWeight: "700",
    color: "white",
    writingDirection: "rtl",
  },
});
