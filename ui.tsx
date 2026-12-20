import { GamePressable } from "./TapGuard";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { alternative, digits, speak, writtenStep } from "./reading";
import type { Question } from "./engine";

export const ReducedMotion = React.createContext(true);
export const colors = {
  ink: "#132843",
  muted: "#465971",
  sea: "#006857",
  mint: "#B1F8DC",
  paper: "#F2F6FB",
  gold: "#FFDB83",
  wrong: "#93293A",
};
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper, direction: "rtl" },
  body: {
    width: "100%",
    maxWidth: 620,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingVertical: 20,
    gap: 16,
  },
  card: {
    backgroundColor: "white",
    padding: 18,
    gap: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#DBE3EE",
  },
  hero: { backgroundColor: colors.ink, padding: 22, gap: 14, borderRadius: 26 },
  button: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: "white",
    paddingVertical: 14,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#657A93",
  },
  track: {
    height: 9,
    borderRadius: 6,
    overflow: "hidden",
    alignItems: "flex-start",
    backgroundColor: "#DFE8EF",
  },
  row: { direction: "rtl", flexDirection: "row", gap: 8, alignItems: "center" },
});
export function Line({
  children,
  size = 18,
  color = colors.ink,
  bold = false,
  title = false,
  spoken,
}: {
  children: string;
  size?: number;
  color?: string;
  bold?: boolean;
  title?: boolean;
  spoken?: string;
}) {
  return (
    <Text
      accessibilityLanguage="ar-SA"
      accessibilityRole={title ? "header" : undefined}
      accessibilityLabel={speak(spoken ?? children)}
      style={{
        textAlign: "right",
        writingDirection: "rtl",
        fontWeight: bold || title ? "700" : "400",
        fontSize: size,
        color,
      }}
    >
      {children}
    </Text>
  );
}
export function TeachingLine({
  children,
  bold,
}: {
  children: string;
  bold?: boolean;
}) {
  return (
    <Line bold={bold} spoken={children}>
      {writtenStep(children)}
    </Line>
  );
}
export function Button({
  content,
  label,
  press,
  hero = false,
  primary = false,
  selected = false,
  tone,
  disabled = false,
  hint,
  describedBy,
  moveControl,
  scrollsToHint,
}: {
  content?: React.ReactNode;
  label: string;
  press: () => void;
  hero?: boolean;
  primary?: boolean;
  selected?: boolean;
  tone?: "yes" | "no";
  disabled?: boolean;
  hint?: string;
  describedBy?: string;
  moveControl?: boolean;
  scrollsToHint?: boolean;
}) {
  const reduced = React.useContext(ReducedMotion);
  const [focused, focus] = useState(false);
  const bg =
    moveControl && disabled
      ? "#516078"
      : hero
        ? colors.mint
        : tone === "no"
          ? colors.wrong
          : tone === "yes" || primary
            ? colors.sea
            : "white";
  return (
    <GamePressable
      moveControl={moveControl}
      scrollsToHint={scrollsToHint}
      accessibilityLanguage="ar-SA"
      accessibilityRole="button"
      accessible
      accessibilityLabel={speak(label)}
      accessibilityHint={hint}
      aria-describedby={describedBy}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      focusable={!disabled}
      onFocus={() => focus(true)}
      onBlur={() => focus(false)}
      onPress={press}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: bg === "white" ? "#657A93" : bg,
          ...(focused && {
            outlineWidth: 3,
            outlineOffset: 2,
            outlineColor: "#A36C00",
          }),
          transform: [{ scale: pressed && !reduced ? 0.98 : 1 }],
        },
      ]}
    >
      {tone === "yes" ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Line bold color="white">
            إجابة صحيحة!
          </Line>
        </View>
      ) : content ? (
        <View
          aria-hidden
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {content}
        </View>
      ) : (
        <Line bold color={hero || bg === "white" ? colors.ink : "white"}>
          {label}
        </Line>
      )}
    </GamePressable>
  );
}
export function Meter({ ratio }: { ratio: number }) {
  return (
    <View style={styles.track}>
      <View
        style={{
          width: `${ratio * 100}%`,
          height: "100%",
          backgroundColor: colors.sea,
        }}
      />
    </View>
  );
}
export function Figure({ q }: { q: Question }) {
  const v = q.visual;
  if (!v) return null;
  const max = Math.max(...v.rows.map((r) => Number(r[1])));
  const bars = v.kind === "bars";
  return (
    <View style={styles.card}>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ gap: 10 }}
      >
        {[v.headers, ...v.rows].map(([label, n], i) => (
          <View key={i} style={{ gap: 6 }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Line bold={!i}>{String(label)}</Line>
              </View>
              <View style={{ flex: 1 }}>
                <Line bold={!i}>{i ? digits(Number(n)) : String(n)}</Line>
              </View>
            </View>
            {bars && i > 0 ? (
              <Meter ratio={Number(n) / max} />
            ) : (
              <View style={{ height: 1, backgroundColor: "#BACCDC" }} />
            )}
          </View>
        ))}
      </View>
      <Line size={16} color={colors.muted}>
        {alternative(q)}
      </Line>
    </View>
  );
}
