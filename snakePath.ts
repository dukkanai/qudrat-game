import { cell, type SnakeMove } from "./snakeEngine";

export type Point = { x: number; y: number };

const stepMs = 300;
const pauseMs = 120;
const linkMs = { snake: 640, ladder: 720, step: 0, stay: 0 };

export function point(n: number): Point {
  const { col, row } = cell(n);
  return { x: col + 0.5, y: row + 0.5 };
}

function between(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// The board and piece use this same centerline before projection.
export function linkPoint(from: number, to: number, t: number): Point {
  if (t <= 0) return point(from);
  if (t >= 1) return point(to);
  const p = between(point(from), point(to), t);
  if (to < from) p.x += 0.15 * Math.sin(3 * Math.PI * t);
  return p;
}

export function duration(move: SnakeMove): number {
  const travel = linkMs[move.kind];
  return (move.landed - move.from) * stepMs + (travel ? pauseMs + travel : 0);
}

// Zero velocity at each cell center keeps turns continuous.
function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

export function sample(move: SnakeMove, elapsedMs: number): Point {
  if (elapsedMs <= 0) return point(move.from);
  if (elapsedMs >= duration(move)) return point(move.to);
  const afterLanding = elapsedMs - (move.landed - move.from) * stepMs;
  if (afterLanding < 0) {
    const steps = Math.floor(elapsedMs / stepMs);
    const n = move.from + steps;
    return between(point(n), point(n + 1), ease(elapsedMs / stepMs - steps));
  }
  if (afterLanding <= pauseMs) return point(move.landed);
  const t = (afterLanding - pauseMs) / linkMs[move.kind];
  return linkPoint(move.landed, move.to, ease(t));
}
