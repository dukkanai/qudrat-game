import { useCallback, useEffect, useRef, useState } from "react";
import type { State } from "../engine";
import { useScene } from "../soundScene";
import { analyze } from "./physics";
import {
  candidate,
  startTower,
  towerStep,
  type Tower,
  type TowerAction,
} from "./game";
import { readTower, TowerChanged, writeTower } from "./storage";

type Change = { next: Tower; action: TowerAction };

// Commit once before revealing a choice or starting the landing animation.
// Retry the same transition, including its original draw, after a failed write.
export function useTower(solo: State) {
  const [game, setGame] = useState<Tower>();
  const [error, fail] = useState("");
  const [busy, mark] = useState(false);
  const [moving, animate] = useState(false);
  const ghost = game?.phase === "placing" ? candidate(game) : undefined;
  const balance =
    game && analyze(ghost ? [...game.blocks, ghost] : game.blocks);
  const load =
    game?.blocks.reduce((sum, block) => sum + block.mass, ghost?.mass ?? 0) ??
    0;
  // Match the visible preview. Stable stacks creak more under accumulated weight.
  const intensity =
    moving ||
    error ||
    !game ||
    !balance ||
    (!ghost && game.phase !== "question")
      ? null
      : balance.status === "falling" || load >= 20
        ? 2
        : balance.status === "warning" || load >= 6
          ? 1
          : 0;
  const cue = useScene("tower", intensity);
  const current = useRef<Tower | undefined>(undefined);
  const pending = useRef<Change | undefined>(undefined);
  const locked = useRef(false);
  const mounted = useRef(false);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const settled = useCallback(() => {
    locked.current = false;
    animate(false);
  }, []);

  async function commit(change?: Change) {
    if (locked.current) return;
    locked.current = true;
    pending.current = change;
    mark(true);
    fail("");
    wait.current = setTimeout(() => {
      if (mounted.current)
        fail("تأخّر الحفظ. يمكنك العودة إلى الألعاب وفتح آخر جولة محفوظة.");
    }, 6000);
    let saved: Tower;
    let fresh = false;
    try {
      const previous = change ? null : await readTower();
      // A slow read may finish after exit and even after a reset. Never seed
      // storage from a screen that is no longer responsible for this game.
      if (!mounted.current) return;
      fresh = !change && !previous;
      saved = change?.next ?? previous ?? startTower(solo);
      if (!previous) await writeTower(saved, current.current ?? null);
    } catch (reason) {
      if (mounted.current) {
        locked.current = false;
        mark(false);
        if (reason instanceof TowerChanged) {
          // A retry must load the current game, never reapply the stale move.
          pending.current = current.current = undefined;
          setGame(undefined);
          fail(
            "تغيّر حفظ البرج أو يجري تحديثه. أعد المحاولة لفتح البرج من جديد.",
          );
          return;
        }
        fail(
          change
            ? "تعذّر حفظ قرارك. أعد المحاولة لحفظه مرة واحدة."
            : "تعذّر فتح البرج المحفوظ أو تجهيز جولة جديدة.",
        );
      }
      return;
    } finally {
      clearTimeout(wait.current);
    }
    if (!mounted.current) return;
    pending.current = undefined;
    fail("");
    mark(false);
    current.current = saved;
    setGame(saved);
    if (change?.action === "place") {
      animate(true);
      if (saved.phase === "collapsed") cue("loss");
      else if (saved.phase === "complete") cue("win");
      else cue(analyze(saved.blocks).status === "warning" ? "special" : "move");
    } else {
      locked.current = false;
      const action = change?.action;
      if (fresh || action === "replay") cue("start");
      else if (typeof action === "object") {
        if ("x" in action) cue("slide");
        else cue(saved.phase === "placing" ? "gain" : "miss");
      }
    }
  }

  useEffect(() => {
    mounted.current = true;
    void commit();
    return () => {
      mounted.current = false;
      clearTimeout(wait.current);
    };
  }, []);

  function send(action: TowerAction) {
    if (locked.current || pending.current || !game || current.current !== game)
      return;
    const next = towerStep(game, action, solo);
    if (next !== game) void commit({ next, action });
  }
  return {
    game,
    balance,
    ghost,
    busy,
    moving,
    settled,
    error,
    send,
    retry: () => commit(pending.current),
  };
}
