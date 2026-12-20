import React, { createContext, useContext, useId, useRef } from "react";
import { Pressable } from "react-native";

type Tap = { x: number; y: number; time: number; target: string };
const LastTap = createContext<React.RefObject<Tap | null> | null>(null);

export function TapGuard({ children }: React.PropsWithChildren) {
  const last = useRef<Tap | null>(null);
  return <LastTap.Provider value={last}>{children}</LastTap.Provider>;
}

// A fast second tap can land on a different control after navigation or a
// layout change. Keep deliberate taps elsewhere and non-pointer activation live.
const doubleTapMs = 400;
const radius = 24;
export function GamePressable({
  onPress,
  ...props
}: React.ComponentProps<typeof Pressable>) {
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
              time - previous.time < doubleTapMs &&
              Math.hypot(x - previous.x, y - previous.y) <= radius
            )
              return;
            last.current = { x, y, time, target };
          }
        }
        onPress?.(event);
      }}
    />
  );
}
