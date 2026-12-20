import React, { useEffect, useRef, useState } from "react";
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
import { placementAdvice } from "./guidance";

const side = (direction: number) => (direction > 0 ? "اليمين" : "اليسار");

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
  const [focused, focus] = useState(false);
  return (
    <GamePressable
      accessibilityRole="button"
      accessibilityLanguage="ar-SA"
      accessibilityLabel={label}
      accessibilityHint={"حرّك القطعة خطوة إلى " + side(right ? 1 : -1)}
      moveControl
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={disabled ? undefined : press}
      onFocus={() => focus(true)}
      onBlur={() => focus(false)}
      style={({ pressed }) => [
        s.arrow,
        focused && s.focused,
        {
          flexDirection: right ? "row-reverse" : "row",
          backgroundColor: disabled ? "#516078" : c.ink,
          opacity: pressed && !disabled ? 0.8 : 1,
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
  const { message, tip } = placementAdvice(game, balance);
  const keys =
    Platform.OS === "web"
      ? {
          onKeyDown(event: React.KeyboardEvent) {
            if (
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            const step =
              event.key === "ArrowRight"
                ? STEP
                : event.key === "ArrowLeft"
                  ? -STEP
                  : 0;
            if (!step) return;
            event.preventDefault();
            if (!busy) send({ x: game.x + step });
          },
        }
      : {};
  const announcement = "الموضع " + description + ". " + message;
  const previous = useRef(game.x);
  useEffect(() => {
    if (previous.current !== game.x && Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(announcement);
    previous.current = game.x;
  }, [game.x, announcement]);
  return (
    <View {...keys} style={{ gap: 10 }}>
      <Heading
        focus={focus}
        text={title}
        label={"إجابة صحيحة. " + title + ". حرّك القطعة ثم ضعها."}
      />
      <View
        style={[s.notice, { backgroundColor: paper }]}
        nativeID="tower-balance"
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
          disabled={busy || game.x <= min}
          press={() => send({ x: game.x - STEP })}
        />
        <Arrow
          right
          disabled={busy || game.x >= max}
          press={() => send({ x: game.x + STEP })}
        />
      </View>
      <Button
        moveControl
        primary
        tone={balance.status === "falling" ? "no" : undefined}
        label="ضع القطعة"
        hint={message}
        describedBy="tower-balance"
        disabled={busy}
        press={() => send("place")}
      />
      <Line size={16} color={c.muted}>
        {tip}
      </Line>
    </View>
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
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  focused: { outlineWidth: 3, outlineOffset: 2, outlineColor: "#A36C00" },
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
