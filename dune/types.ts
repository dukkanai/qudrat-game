export type Sand = "soft" | "firm";
export type Pedals = { gas: number; brake: number }; // requested 0..1
export type Axle = {
  abs: number;
  scrub: number;
  omega: number;
  angle: number; // rad/s, rad positive rolling forward
  slip: number;
  load: number; // signed slip ratio, combined normal load in N
  compression: number; // m, 0..0.32 from full droop
  sink: number; // 0..1
};
export type Drive = {
  shiftTick: number;
  tick: number;
  sand: Sand;
  x: number;
  y: number;
  vx: number;
  vy: number; // m, m/s CG; +x forward +y up
  pitch: number;
  pitchRate: number; // rad nose up positive
  front: Axle;
  rear: Axle;
  gas: number;
  brake: number;
  rpm: number;
  gear: number;
  impact: number; // m/s landing on this tick only
};
