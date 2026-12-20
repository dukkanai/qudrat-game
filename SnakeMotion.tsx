import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { SnakeBoard } from "./SnakeBoard";
import type { SnakeMove } from "./snakeEngine";
import { duration, point, sample } from "./snakePath";

type Props = {
  position: number;
  move: SnakeMove | null;
  reduced: boolean;
  onDone: () => void;
};

// Bound visual progress after a stalled frame so the piece never skips a cell.
const maxFrameMs = 40;

export function SnakeMotion({ position, move, reduced, onDone }: Props) {
  const { from, landed, to, kind } = move ?? {};
  const path = useMemo(
    () =>
      from !== undefined && landed !== undefined && to !== undefined && kind
        ? { from, landed, to, kind }
        : null,
    [from, landed, to, kind],
  );
  const [frame, setFrame] = useState<{
    path: SnakeMove;
    elapsed: number;
  } | null>(null);
  const completed = useRef<SnakeMove | null>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useLayoutEffect(() => {
    if (!path || completed.current === path) return;
    const total = duration(path);
    const finish = () => {
      completed.current = path;
      setFrame({ path, elapsed: total });
      done.current();
    };
    if (reduced || total === 0) {
      finish();
      return;
    }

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
      setFrame({ path, elapsed });
      request = requestAnimationFrame(tick);
    };
    let request = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(request);
    };
  }, [path, reduced]);

  const elapsed = frame?.path === path ? frame.elapsed : 0;
  const cursor =
    path && !reduced && elapsed < duration(path)
      ? sample(path, elapsed)
      : undefined;
  let glow = 0;
  if (
    cursor &&
    path &&
    path.landed !== path.to &&
    elapsed > duration({ ...path, kind: "step", to: path.landed })
  ) {
    const start = point(path.landed).y;
    const progress = (cursor.y - start) / (point(path.to).y - start);
    if (progress > 0 && progress < 1) glow = Math.sin(Math.PI * progress);
  }
  return <SnakeBoard position={position} cursor={cursor} glow={glow} />;
}
