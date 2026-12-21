import React, { useLayoutEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import type { Pedals } from "./types";

const keys = [
  { id: "gas", title: "بنزين", face: "#FFBC54", edge: "#BF7627", bars: 3 },
  { id: "ease", title: "خفّف", face: "#96E6DA", edge: "#498E91", bars: 2 },
  { id: "brake", title: "فرامل", face: "#FFA896", edge: "#BB6054", bars: 1 },
] as const;
type Key = (typeof keys)[number]["id"];
type Props = { onChange: (p: Pedals) => void };

function pedals(key: Key | null): Pedals {
  return {
    gas: key === "gas" ? 1 : key === "ease" ? 0.7 : 0,
    brake: key === "brake" ? 1 : 0,
  };
}

export function Controls({ onChange }: Props) {
  const touches = useRef(new Map<string, Key>());
  const [active, setActive] = useState<Key | null>(null);
  const listener = useRef(onChange);
  useLayoutEffect(() => {
    listener.current = onChange;
  }, [onChange]);
  useLayoutEffect(() => {
    const held = touches.current;
    return () => {
      if (held.size) listener.current(pedals(null));
      held.clear();
    };
  }, []);

  function update(event: GestureResponderEvent, key: Key | null) {
    const held = touches.current;
    const touch = event.nativeEvent;
    // iOS can dispatch several fingers at once, even across different pedals.
    if (key) {
      // Fabric on iOS supplies targetTouches, Android supplies changedTouches.
      const native = touch as typeof touch & {
        targetTouches?: typeof touch.changedTouches;
      };
      const starts = native.targetTouches?.length
        ? native.targetTouches
        : touch.changedTouches;
      for (const t of starts?.length ? starts : [touch])
        held.set(t.identifier, key);
    } else {
      for (const t of touch.changedTouches?.length
        ? touch.changedTouches
        : [touch])
        held.delete(t.identifier);
    }
    const pressed = Array.from(held.values());
    const next = pressed.includes("brake")
      ? "brake"
      : pressed.includes("ease")
        ? "ease"
        : pressed.includes("gas")
          ? "gas"
          : null;
    listener.current(pedals(next));
    setActive(next);
  }
  return (
    <View style={styles.row}>
      {keys.map(({ id, title, face, edge, bars }) => (
        <View
          key={id}
          testID={`dune-${id}`}
          accessible
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityState={{ selected: active === id }}
          onTouchStart={(e) => update(e, id)}
          onTouchEnd={(e) => update(e, null)}
          onTouchCancel={(e) => update(e, null)}
          style={[styles.key, { backgroundColor: edge }]}
        >
          <View
            pointerEvents="none"
            style={[
              styles.face,
              { backgroundColor: face },
              active === id && styles.down,
            ]}
          >
            <View style={styles.pattern}>
              {Array.from({ length: bars }, (_, index) => (
                <View key={index} style={styles.bar} />
              ))}
            </View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={styles.label}>
              {title}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    direction: "rtl",
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: "#0A2232",
  },
  key: { flex: 1, height: 70, borderRadius: 18 },
  face: {
    flex: 1,
    marginBottom: 5,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    gap: 3,
  },
  down: {
    transform: [{ translateY: 5 }],
    borderWidth: 3,
    borderColor: "#FFF4DA",
  },
  pattern: { flexDirection: "row", gap: 3 },
  bar: { width: 9, height: 4, borderRadius: 2, backgroundColor: "#0A2232" },
  label: {
    color: "#0A2232",
    fontSize: 21,
    fontWeight: "800",
    textAlign: "center",
    writingDirection: "rtl",
    maxWidth: "96%",
  },
});
