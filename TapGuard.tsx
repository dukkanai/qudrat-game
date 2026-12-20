import React, { createContext, useContext, useId, useRef } from "react";
import { Pressable } from "react-native";

type Tap = { x: number; y: number; until: number; target: string };
const LastTap = createContext<React.RefObject<Tap | null> | null>(null);

export function TapGuard({ children }: React.PropsWithChildren) {
  const last = useRef<Tap | null>(null);
  return <LastTap.Provider value={last}>{children}</LastTap.Provider>;
}

// A fast second tap can land on a different control after navigation or a
// layout change. Keep deliberate taps elsewhere and non-pointer activation live.
const doubleTapMs = 400;
// Revealing or dismissing a hint also scrolls the card underneath the finger.
const hintScrollMs = 650;
const radius = 24;
export function GamePressable({
  onPress,
  scrollsToHint = false,
  ...props
}: React.ComponentProps<typeof Pressable> & { scrollsToHint?: boolean }) {
  const last = useContext(LastTap);
  const id = useId();
  return (
    <Pressable
      {...props}
      onPress={(event) => {
        const pointer = event?.nativeEvent;
        if (last && pointer) {
          const { pageX: x, pageY: y } = pointer;
          if (Number.isFinite(x) && Number.isFinite(y) && (x || y)) {
            const time = performance.now();
            const target = id + props.accessibilityLabel;
            const previous = last.current;
            if (
              previous &&
              target !== previous.target &&
              time < previous.until &&
              Math.hypot(x - previous.x, y - previous.y) <= radius
            )
              return;
            const until = time + (scrollsToHint ? hintScrollMs : doubleTapMs);
            last.current = { x, y, until, target };
          }
        }
        onPress?.(event);
      }}
    />
  );
}
