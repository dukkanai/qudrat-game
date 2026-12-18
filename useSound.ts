import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { playEffect, stopEffects, Effect } from "./effects";

const soundKey = "solo-muted-v1";
export function useSound() {
  const [muted, setMuted] = useState<boolean | null>(null);
  const [reader, setReader] = useState<boolean | null>(null);
  const [warning, warn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const foreground = useRef(
    AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  const allowed = useRef(false);
  const mounted = useRef(false);
  const queue = useRef(Promise.resolve());
  function stop() {
    clearTimeout(timer.current);
    stopEffects();
  }
  useEffect(() => {
    mounted.current = true;
    let current = true;
    let observed = false;
    void AsyncStorage.getItem(soundKey).then(
      (value) => {
        if (current) setMuted(value === "1");
      },
      () => {
        if (current) {
          setMuted(true);
          warn(true);
        }
      },
    );
    const change = (enabled: boolean) => {
      if (!current) return;
      if (enabled) {
        allowed.current = false;
        stop();
      }
      setReader(enabled);
    };
    const sub = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      (value) => {
        observed = true;
        change(value);
      },
    );
    void AccessibilityInfo.isScreenReaderEnabled().then(
      (value) => {
        if (!observed) change(value);
      },
      () => {
        if (!observed) change(true);
      },
    );
    const life = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (!foreground.current) stop();
    });
    return () => {
      current = false;
      mounted.current = false;
      sub.remove();
      life.remove();
      stop();
    };
  }, []);
  useEffect(() => {
    allowed.current = muted === false && reader === false;
  }, [muted, reader]);
  function toggle() {
    if (muted === null) return;
    const next = !muted;
    if (next) {
      allowed.current = false;
      stop();
    }
    setMuted(next);
    queue.current = queue.current
      .then(() => AsyncStorage.setItem(soundKey, next ? "1" : "0"))
      .then(
        () => {
          if (mounted.current) warn(false);
        },
        () => {
          if (mounted.current) warn(true);
        },
      );
  }
  function cue(name: Effect) {
    if (mounted.current && allowed.current && foreground.current)
      playEffect(name);
  }
  function feedback(hit: boolean, done: boolean) {
    if (!allowed.current || !foreground.current) return;
    cue(hit ? "correct" : "wrong");
    if (done) timer.current = setTimeout(() => cue(hit ? "win" : "loss"), 280);
  }
  return { muted, reader, warning, toggle, feedback, stop };
}
