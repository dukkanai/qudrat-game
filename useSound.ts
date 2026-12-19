import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { playEffect, stopEffects, Effect } from "./effects";

const soundKey = "solo-muted-v1";
export function useSound() {
  const [muted, setMuted] = useState<boolean | null>(null);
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
    const life = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (!foreground.current) stop();
    });
    return () => {
      current = false;
      mounted.current = false;
      life.remove();
      stop();
    };
  }, []);
  useEffect(() => {
    allowed.current = muted === false;
  }, [muted]);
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
    clearTimeout(timer.current);
    if (!mounted.current || !allowed.current || !foreground.current) return;
    cue(hit ? "correct" : "wrong");
    if (done) timer.current = setTimeout(() => cue(hit ? "win" : "loss"), 280);
  }
  return { muted, warning, toggle, feedback, stop };
}
