import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { SnakeBoard } from "./SnakeBoard";
import type { SnakeMove } from "./snakeEngine";
import { duration, point, sample } from "./snakePath";

type Props = {
  position: number;
  move: SnakeMove | null;
  reduced: boolean;
  onStep?: () => void;
  onTransfer?: (kind: "ladder" | "snake") => void;
  onDone: () => void;
};

// Bound visual progress after a stalled frame so the piece never skips a cell.
const maxFrameMs = 40;

export function SnakeMotion({
  position,
  move,
  reduced,
  onDone,
  onStep,
  onTransfer,
}: Props) {
  const { from, landed, to, kind } = move ?? {};
  const path = useMemo(
    () =>
      from !== undefined && landed !== undefined && to !== undefined && kind
        ? { from, landed, to, kind }
        : null,
    [from, landed, to, kind],
  );
  const landing = path
    ? duration({ ...path, kind: "step", to: path.landed })
    : 0;
  const [frame, setFrame] = useState<{
    path: SnakeMove;
    elapsed: number;
  } | null>(null);
  const completed = useRef<SnakeMove | null>(null);
  const events = useRef({ onDone, onStep, onTransfer });
  useLayoutEffect(() => {
    events.current = { onDone, onStep, onTransfer };
  }, [onDone, onStep, onTransfer]);

  useLayoutEffect(() => {
    if (!path || completed.current === path) return;
    const total = duration(path);
    const finish = () => {
      completed.current = path;
      setFrame({ path, elapsed: total });
      events.current.onDone();
    };
    if (reduced || total === 0) {
      finish();
      return;
    }

    // Use the animation clock, including its frame cap and the pause at a link.
    const step = landing / (path.landed - path.from);
    let nextStep = step;
    let transferred = false;
    let previous: number | undefined;
    let elapsed = 0;
    let active = true;
    const tick = (now: number) => {
      if (!active) return;
      elapsed += Math.min(maxFrameMs, Math.max(0, now - (previous ?? now)));
      previous = now;
      if (elapsed >= total) {
        finish();
        return;
      }
      // onDone owns the final impact on an ordinary move or a win.
      if (elapsed >= nextStep && nextStep <= landing) {
        nextStep += step;
        events.current.onStep?.();
      }
      if (
        !transferred &&
        elapsed > landing &&
        (path.kind === "ladder" || path.kind === "snake") &&
        sample(path, elapsed).y !== point(path.landed).y
      ) {
        transferred = true;
        events.current.onTransfer?.(path.kind);
      }
      setFrame({ path, elapsed });
      request = requestAnimationFrame(tick);
    };
    let request = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(request);
    };
  }, [path, reduced, landing]);

  const elapsed = frame?.path === path ? frame.elapsed : 0;
  const cursor =
    path && !reduced && elapsed < duration(path)
      ? sample(path, elapsed)
      : undefined;
  let glow = 0;
  if (cursor && path && path.landed !== path.to && elapsed > landing) {
    const start = point(path.landed).y;
    const progress = (cursor.y - start) / (point(path.to).y - start);
    if (progress > 0 && progress < 1) glow = Math.sin(Math.PI * progress);
  }
  return <SnakeBoard position={position} cursor={cursor} glow={glow} />;
}
