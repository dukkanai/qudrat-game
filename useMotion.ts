import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const motionKey = "solo-reduce-motion-v1";

export function useMotion() {
  const [system, setSystem] = useState(true);
  const [preference, setPreference] = useState(true);
  const [warning, warn] = useState(false);
  const mounted = useRef(false);
  const sequence = useRef(0);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    mounted.current = true;
    let active = true;
    let changed = false;
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        changed = true;
        if (active) setSystem(value);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (active && !changed) setSystem(value);
      },
      () => {
        if (active && !changed) setSystem(true);
      },
    );
    void AsyncStorage.getItem(motionKey).then(
      (value) => {
        if (active && sequence.current === 0) setPreference(value === "1");
      },
      () => {
        if (active && sequence.current === 0) warn(true);
      },
    );
    return () => {
      mounted.current = active = false;
      sub.remove();
    };
  }, []);
  function toggle() {
    if (system) return;
    const next = !preference;
    const ticket = ++sequence.current;
    setPreference(next);
    queue.current = queue.current
      .then(() => AsyncStorage.setItem(motionKey, next ? "1" : "0"))
      .then(
        () => {
          if (mounted.current && sequence.current === ticket) warn(false);
        },
        () => {
          if (mounted.current && sequence.current === ticket) warn(true);
        },
      );
  }
  return { reduced: system || preference, system, toggle, warning };
}
