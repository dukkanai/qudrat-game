// Run from the repository root. No app, network, wall clock or random input.
const fs = require("node:fs"),
  ts = require("typescript");
require.extensions[".ts"] = (m, p) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(p, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    p,
  );
const { step, initialDrive } = require("../dune/physics");
const { crest, finish } = require("../dune/ground");
const { mix } = require("../dune/mix");
const slip = (s) => Math.max(s.front.slip, s.rear.slip);
const threshold = 0.5;
const rounded = (n) => (typeof n === "number" ? Number(n.toFixed(6)) : n);
const lines = [];
const axle = (a, key) =>
  Object.fromEntries(
    Object.entries({
      contact: Number(a.load > 0),
      load_N: a.load,
      compression_m: a.compression,
      omega_rad_s: a.omega,
      rim_m_s: 0.4 * a.omega,
      slip: a.slip,
      sink: a.sink,
    }).map(([k, v]) => [key + "_" + k, v]),
  );
function run(id, sand, control, limit = 900) {
  let s = initialDrive(sand),
    gas = 0,
    dist = 0;
  const stats = {
    id,
    sand,
    eased: 0,
    firstThreshold: null,
    crestSpeed: null,
    airTicks: 0,
    peakImpact: 0,
    maxSpeed: 0,
    peakSink: 0,
    peakRim: 0,
  };
  for (;;) {
    const speed = Math.hypot(s.vx, s.vy);
    const row = {
      id,
      tick: s.tick,
      t_s: s.tick / 60,
      requested: gas,
      gas: s.gas,
      brake: s.brake,
      x_m: s.x,
      y_m: s.y,
      path_m: dist,
      vx: s.vx,
      vy: s.vy,
      speed_m_s: speed,
      pitch_rad: s.pitch,
      ...axle(s.front, "front"),
      ...axle(s.rear, "rear"),
      gear: s.gear,
      rpm: s.rpm,
      impact_m_s: s.impact,
      ...mix(s),
    };
    if (!lines.length) lines.push(Object.keys(row).join(","));
    if (
      Object.values(row)
        .slice(1)
        .some((n) => !Number.isFinite(n))
    )
      throw Error(id);
    lines.push(Object.values(row).map(rounded).join(","));
    if (slip(s) >= threshold) stats.firstThreshold ??= s.tick / 60;
    if (s.x >= crest) stats.crestSpeed ??= speed;
    if (!s.front.load && !s.rear.load) stats.airTicks++;
    stats.peakImpact = Math.max(stats.peakImpact, s.impact);
    stats.peakSink = Math.max(stats.peakSink, s.front.sink, s.rear.sink);
    stats.peakRim = Math.max(
      stats.peakRim,
      0.4 * s.front.omega,
      0.4 * s.rear.omega,
    );
    stats.maxSpeed = Math.max(stats.maxSpeed, speed);
    if (s.tick >= limit || s.x >= finish || s.x <= -5) break;
    gas = control(s);
    if (gas < 1) stats.eased++;
    const next = step(s, { gas, brake: 0 });
    dist += Math.hypot(next.x - s.x, next.y - s.y);
    s = next;
  }
  return {
    ...stats,
    ticks: s.tick,
    seconds: s.tick / 60,
    x: s.x,
    path: dist,
    speed: Math.hypot(s.vx, s.vy),
    finished: s.x >= finish,
  };
}
const results = [
  run("fullSoft", "soft", () => 1),
  run("easeSoft", "soft", (s) => (slip(s) >= threshold ? 0 : 1)),
  run("fullFirm", "firm", () => 1),
  run("recover", "soft", (s) => (s.tick >= 900 ? 0.7 : 1), 1800),
];
const summary =
  JSON.stringify(
    { hz: 60, threshold, finish, results },
    (_, v) => rounded(v),
    2,
  ) + "\n";
fs.mkdirSync("docs/dune", { recursive: true });
fs.writeFileSync("docs/dune/telemetry.csv", lines.join("\n") + "\n");
fs.writeFileSync("docs/dune/summary.json", summary);
console.log(summary);
