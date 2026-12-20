import { GamePressable } from "./TapGuard";
import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  useWindowDimensions,
  Text,
  View,
} from "react-native";
import { colors as c } from "./ui";

const tabs = [
  { id: "home", label: "ألعاب" },
  { id: "skills", label: "تقدّمي" },
  { id: "settings", label: "إعدادات" },
] as const;
export type Tab = (typeof tabs)[number]["id"];

function Icon({ tab, color }: { tab: Tab; color: string }) {
  return (
    <View
      style={s.icon}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {tab === "home" ? (
        <View style={s.tiles}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={{
                width: 8,
                height: 8,
                backgroundColor: color,
                borderRadius: i === 0 ? 4 : 2,
              }}
            />
          ))}
        </View>
      ) : tab === "skills" ? (
        <View style={s.bars}>
          {[8, 14, 20].map((height) => (
            <View
              key={height}
              style={{
                height,
                width: 5,
                borderRadius: 2,
                backgroundColor: color,
              }}
            />
          ))}
        </View>
      ) : (
        [3, 12, 5].map((marginStart) => (
          <View
            key={marginStart}
            style={{
              backgroundColor: color,
              height: 2,
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 7,
                height: 7,
                marginStart,
                borderRadius: 4,
                backgroundColor: color,
              }}
            />
          </View>
        ))
      )}
    </View>
  );
}

export function BottomTabs({
  current,
  select,
  disabled,
}: {
  current: Tab;
  select: (next: Tab) => void;
  disabled: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  // Reserve enough inline space for the longest Arabic label.
  // Browser text zoom can change the label size without updating fontScale.
  const [labelWidth, setLabelWidth] = useState(0);
  const stacked =
    (Math.min(width, 620) - 28) / 3 < Math.max(66 * fontScale, labelWidth);
  const [focused, focus] = useState<Tab>();
  const previous = useRef(current);
  useEffect(() => {
    if (previous.current !== current) {
      previous.current = current;
      AccessibilityInfo.announceForAccessibility(
        "التبويب الحالي، " + tabs.find((t) => t.id === current)!.label,
      );
    }
  }, [current]);
  return (
    <View
      testID="bottom-tabs"
      accessibilityRole="tablist"
      style={[s.bar, stacked && s.stack]}
    >
      {tabs.map(({ id, label }) => {
        const selected = id === current;
        const color = selected ? c.ink : "white";
        return (
          <GamePressable
            key={id}
            accessible
            accessibilityLanguage="ar-SA"
            accessibilityRole="tab"
            accessibilityLabel={label}
            aria-selected={selected}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => select(id)}
            onFocus={() => focus(id)}
            onBlur={() => focus(undefined)}
            style={({ pressed }) => [
              s.tab,
              stacked && s.wideTab,
              selected && s.selected,
              pressed && s.pressed,
              focused === id && s.focused,
            ]}
          >
            <Icon tab={id} color={color} />
            <Text
              onLayout={
                Platform.OS === "web" && id === "settings"
                  ? (event) =>
                      setLabelWidth(Math.ceil(event.nativeEvent.layout.width))
                  : undefined
              }
              style={[s.label, { color }]}
            >
              {label}
            </Text>
          </GamePressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    width: "100%",
    maxWidth: 620,
    alignSelf: "center",
    direction: "rtl",
    flexDirection: "row",
    padding: 8,
    gap: 6,
    backgroundColor: c.ink,
    borderTopStartRadius: 24,
    borderTopEndRadius: 24,
  },
  stack: { flexDirection: "column" },
  wideTab: { flex: 0, minHeight: 48, flexDirection: "row", gap: 10 },
  tab: {
    flex: 1,
    minHeight: 56,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    borderRadius: 16,
  },
  selected: { backgroundColor: c.mint },
  pressed: { opacity: 0.8 },
  focused: { outlineWidth: 2, outlineOffset: 1, outlineColor: c.gold },
  label: {
    flexShrink: 1,
    textAlign: "center",
    writingDirection: "rtl",
    fontWeight: "700",
    fontSize: 16,
  },
  icon: { width: 20, height: 20, justifyContent: "space-evenly" },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 3 },
  bars: { flexDirection: "row", gap: 2, alignItems: "flex-end" },
});
