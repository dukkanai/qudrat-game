import { height, slope } from "./ground";
import type { Axle, Drive, Sand, Pedals } from "./types";

const dt = 1 / 120,
  mass = 2000,
  gravity = 9.81,
  radius = 0.4,
  halfBase = 1.55;
const inertia = (mass * (4.6 ** 2 + 1.3 ** 2)) / 12;
const rest = (mass * gravity) / (4 * 40000),
  travel = 0.32;
const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(x, max));
const pedal = (x: number) => (Number.isFinite(x) ? clamp(x) : 0);
function axle(): Axle {
  return {
    omega: 0,
    angle: 0,
    slip: 0,
    load: (mass * gravity) / 2,
    compression: rest,
    sink: 0,
    abs: 1,
    scrub: 0,
  };
}
export function initialDrive(sand: Sand): Drive {
  return {
    sand,
    tick: 0,
    x: 0,
    y: 0.75,
    vx: 0,
    vy: 0,
    pitch: 0,
    pitchRate: 0,
    front: axle(),
    rear: axle(),
    gas: 0,
    brake: 0,
    rpm: 900,
    gear: 1,
    shiftTick: -60,
    impact: 0,
  };
}

// Intersect the wheel circle and the local tangent along the suspension axis.
// Refine at the contact patch (not the hub) for changing slopes.
function contact(s: Drive, offset: number) {
  const c = Math.cos(s.pitch),
    b = Math.sin(s.pitch);
  let x = s.x + offset * c + 0.75 * b;
  let compression = 0,
    tx = 1,
    ty = 0;
  for (let i = 0; i < 3; i++) {
    const grade = slope(x);
    tx = 1 / Math.sqrt(1 + grade * grade);
    ty = tx * grade;
    const gap =
      (s.y + offset * b - (0.35 + rest) * c - height(x)) * tx -
      (s.x + offset * c + (0.35 + rest) * b - x) * ty;
    compression = (radius - gap) / Math.max(0.5, c * tx + b * ty);
    x =
      s.x +
      offset * c +
      (0.35 + rest - clamp(compression, 0, travel)) * b +
      radius * ty;
  }
  const rx = x - s.x,
    ry = height(x) - s.y;
  const vx = s.vx - s.pitchRate * ry,
    vy = s.vy + s.pitchRate * rx;
  return {
    tx,
    ty,
    rx,
    ry,
    compression,
    u: vx * tx + vy * ty,
    closing: vx * ty - vy * tx,
  };
}

function engine(s: Drive) {
  const spin =
    ((Math.abs(s.front.omega) + Math.abs(s.rear.omega)) * 15) / Math.PI;
  const ratio = () => (s.gear === 1 ? 16 : 9);
  if (s.tick - s.shiftTick >= 24) {
    if (
      (s.gear === 1 && spin * ratio() > 5200) ||
      (s.gear === 2 && spin * ratio() < 2300)
    ) {
      s.gear = 3 - s.gear;
      s.shiftTick = s.tick;
    }
  }
  s.rpm = Math.max(900, spin * ratio());
  // Short launch calibration: 330 Nm at idle, 360 at 2500 rpm.
  const torque =
    s.rpm < 2500
      ? 330 + (30 * (s.rpm - 900)) / 1600
      : 360 * clamp((6200 - s.rpm) / 1200);
  return s.brake
    ? 0
    : s.gas * torque * ratio() * 0.9 * clamp((s.tick - s.shiftTick) / 6, 0.4);
}

function suspension(
  a: Axle,
  { closing, compression }: ReturnType<typeof contact>,
) {
  a.compression = clamp(compression, 0, travel);
  a.load =
    compression < 0
      ? 0
      : 2 *
        Math.max(
          0,
          40000 * a.compression +
            5600 * closing +
            180000 * Math.max(0, a.compression - 0.26),
        );
  if (!a.load) a.scrub = a.slip = 0;
}

function tire(s: Drive, a: Axle, p: ReturnType<typeof contact>, drive: number) {
  const soft = s.sand === "soft";
  const peak = soft ? 0.25 : 0.15,
    mu = soft ? 0.55 : 0.75,
    tail = soft ? 0.325 : 0.58;
  const { u } = p;
  suspension(a, p);
  const slip = (w: number) =>
    (radius * w - u) / Math.max(1, Math.abs(u), Math.abs(radius * w));
  const prior = slip(a.omega);
  a.abs = clamp(
    a.abs +
      dt *
        (a.load && Math.abs(u) > 1 && Math.sign(u) * prior < -peak ? -12 : 3),
    0.15,
    1,
  );
  const brake = s.brake * 4400 * a.abs;
  const free = a.omega + (dt * (drive - 18 * (1 - s.gas) * a.omega)) / 6;
  // Implicit wheel speed on the rising branch avoids chatter at low speed.
  // Freeze post-peak friction for one substep to retain a unique solution.
  const limit =
    a.load *
    (mu + (tail - mu) * clamp((Math.abs(prior) - peak) / (0.8 - peak)));
  function spin(force: number) {
    const w = free - (dt * radius * force) / 6;
    return Math.sign(w) * Math.max(0, Math.abs(w) - (dt * brake) / 6);
  }
  let lo = -limit,
    hi = limit;
  for (let i = 0; i < 16 && hi > lo; i++) {
    const mid = (lo + hi) / 2;
    const request = (a.load * mu * slip(spin(mid))) / peak;
    if (request === mid) {
      lo = hi = mid;
    } else if (request > mid) lo = mid;
    else hi = mid;
  }
  const traction = (lo + hi) / 2;
  a.omega = spin(traction);
  a.angle += dt * a.omega;
  a.slip = a.load ? slip(a.omega) : 0;
  a.scrub = a.load ? Math.abs(radius * a.omega - u) : 0;
  if (a.load) {
    if (soft && s.gas > 0 && drive > 0 && a.slip > 0.5 && Math.abs(u) < 3)
      a.sink = clamp(a.sink + 0.6 * dt);
    else if (
      !soft ||
      Math.abs(u) > 4 ||
      (s.gas < 0.8 && Math.abs(a.slip) < 0.25)
    )
      a.sink = clamp(a.sink - 0.4 * dt);
  }
  const roll =
    a.load * (soft ? 0.09 + 0.09 * a.sink : 0.04) * Math.tanh(u / 0.3);
  return traction - roll;
}

// End of travel: resolve only the inward normal velocity, without restitution.
// A projected impulse also handles landings where only one axle bottoms out.
function stop(s: Drive, offset: number) {
  const p = contact(s, offset);
  if (p.compression <= travel) return;
  const arm = p.rx * p.tx + p.ry * p.ty;
  const effectiveMass = 1 / (1 / mass + (arm * arm) / inertia);
  const impulse = Math.max(0, p.closing) * effectiveMass;
  s.vx -= (impulse * p.ty) / mass;
  s.vy += (impulse * p.tx) / mass;
  s.pitchRate += (arm * impulse) / inertia;
  const correction = (p.compression - travel) * effectiveMass;
  s.x -= (correction * p.ty) / mass;
  s.y += (correction * p.tx) / mass;
  s.pitch += (arm * correction) / inertia;
}

function advance(s: Drive) {
  const torque = engine(s);
  // Closed-throttle driveline drag (18 N m s per axle in tire) and
  // viscous centre coupling. Equal and opposite transfer, no net torque.
  const coupling = (1 - s.gas) * 50 * (s.front.omega - s.rear.omega);
  const front = contact(s, halfBase),
    rear = contact(s, -halfBase);
  let shear = 0,
    fx = 0,
    fy = -mass * gravity,
    moment = 0;
  for (const offset of [halfBase, -halfBase]) {
    const a = offset > 0 ? s.front : s.rear;
    const p = offset > 0 ? front : rear;
    const traction = tire(
      s,
      a,
      p,
      torque / 2 + (offset > 0 ? -coupling : coupling),
    );

    shear += traction;
    const x = traction * p.tx - a.load * p.ty,
      y = traction * p.ty + a.load * p.tx;
    fx += x;
    fy += y;
    moment += p.rx * y - p.ry * x;
  }
  s.vx += (dt * fx) / mass;
  s.vy += (dt * fy) / mass;
  s.pitchRate += (dt * moment) / inertia;
  // At walking speed locked wheels can hold the slope within static grip.
  if (
    s.brake &&
    s.front.load &&
    s.rear.load &&
    !s.front.omega &&
    !s.rear.omega
  ) {
    const grade = slope(s.x);
    const tx = 1 / Math.sqrt(1 + grade * grade),
      ty = grade * tx;
    const speed = s.vx * tx + s.vy * ty;
    const capacity = Math.min(
      (8800 * s.brake) / radius,
      (s.sand === "soft" ? 0.55 : 0.75) * (s.front.load + s.rear.load),
    );
    const impulse = clamp(
      -mass * speed,
      (-capacity - shear) * dt,
      (capacity - shear) * dt,
    );
    if (Math.abs(speed) < 0.25) {
      s.vx += (tx * impulse) / mass;
      s.vy += (ty * impulse) / mass;
      s.pitchRate += (impulse * (s.y - height(s.x)) * tx) / inertia;
    }
  }
  s.x += dt * s.vx;
  s.y += dt * s.vy;
  s.pitch += dt * s.pitchRate;
  // Sweep from the old to the new wheel gaps on the continuous ridge.
  let f = contact(s, halfBase),
    r = contact(s, -halfBase);
  if (front.compression < 0 && rear.compression < 0) {
    if (f.compression >= 0) s.impact = Math.max(s.impact, f.closing);
    if (r.compression >= 0) s.impact = Math.max(s.impact, r.closing);
  }
  if (f.compression > travel || r.compression > travel) {
    for (let i = 0; i < 3; i++) {
      stop(s, halfBase);
      stop(s, -halfBase);
    }
    f = contact(s, halfBase);
    r = contact(s, -halfBase);
  }
  suspension(s.front, f);
  suspension(s.rear, r);
}

export function step(prev: Drive, input: Pedals): Drive {
  const s = {
    ...prev,
    front: { ...prev.front },
    rear: { ...prev.rear },
    impact: 0,
  };
  const brake = pedal(input.brake);
  s.brake += clamp(brake - s.brake, -1 / 12, 1 / 12);
  const gas = brake || s.brake ? 0 : pedal(input.gas);
  s.gas += clamp(gas - s.gas, -1 / 9, 1 / 27);
  advance(s);
  advance(s);
  s.tick++;
  return s;
}
