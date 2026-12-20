import React, {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { Platform, Pressable } from "react-native";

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
type PressProps = React.ComponentProps<typeof Pressable>;

// RN Web refreshes PressResponder in a passive effect. A tap immediately
// after a saved move can otherwise reach the previous, disabled handler.
// Keep focus through these short locks and bind the displayed move at layout.
function WebMoveButton({ disabled, onPress, ...props }: PressProps) {
  const active = useRef<PressProps["onPress"]>(undefined);
  useLayoutEffect(() => {
    active.current = disabled ? undefined : onPress;
    return () => {
      active.current = undefined;
    };
  }, [disabled, onPress]);
  return (
    <Pressable
      {...props}
      ref={(node) => {
        (node as unknown as HTMLElement | null)?.setAttribute?.(
          "aria-disabled",
          String(!!disabled),
        );
      }}
      onPress={(event) => active.current?.(event)}
    />
  );
}

export function GamePressable({
  onPress,
  scrollsToHint = false,
  moveControl = false,
  ...props
}: PressProps & { scrollsToHint?: boolean; moveControl?: boolean }) {
  const last = useContext(LastTap);
  const id = useId();
  const Control =
    moveControl && Platform.OS === "web" ? WebMoveButton : Pressable;
  return (
    <Control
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
