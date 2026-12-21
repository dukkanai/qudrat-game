import { height, finish, crest } from "./ground";
import type { Drive, Sand } from "./types";

type Point = [number, number, number];
const tau = 2 * Math.PI;
const charcoal = 0x202431,
  steel = 0x90a5aa,
  ivory = 0xfff3d9,
  petrol = 0x116375,
  gold = 0xffae38;

// Palette values are display RGB. Bake the directional light once per face.
class Geometry {
  private data: number[] = [];
  tri(a: Point, b: Point, c: Point, color: number, light = 1) {
    const r = ((color >> 16) * light) / 255,
      g = (((color >> 8) & 255) * light) / 255,
      blue = ((color & 255) * light) / 255;
    this.data.push(...a, r, g, blue, ...b, r, g, blue, ...c, r, g, blue);
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: number, light = 1) {
    this.tri(a, b, c, color, light);
    this.tri(a, c, d, color, light);
  }
  box(
    x: number,
    y: number,
    z: number,
    length: number,
    h: number,
    w: number,
    color: number,
  ) {
    const corner = (a: number, b: number, c: number): Point => [
      x + (a * length) / 2,
      y + (b * h) / 2,
      z + (c * w) / 2,
    ];
    for (const s of [-1, 1]) {
      this.quad(
        corner(s, -1, -1),
        corner(s, -1, 1),
        corner(s, 1, 1),
        corner(s, 1, -1),
        color,
        s === 1 ? 0.7 : 0.84,
      );
      this.quad(
        corner(-1, s, -1),
        corner(-1, s, 1),
        corner(1, s, 1),
        corner(1, s, -1),
        color,
        s === 1 ? 1 : 0.49,
      );
      this.quad(
        corner(-1, -1, s),
        corner(-1, 1, s),
        corner(1, 1, s),
        corner(1, -1, s),
        color,
        s === 1 ? 0.93 : 0.67,
      );
    }
  }
  vertices() {
    return new Float32Array(this.data);
  }
}

// Hand-built extended cab, local coordinates in metres around the unloaded CG.
function pickup() {
  const m = new Geometry();
  m.box(-0.11, -0.025, 0, 4.87, 0.49, 1.25, charcoal);
  m.box(0.22, 0.096, 0, 2.38, 0.67, 1.29, petrol);
  m.box(1.63, 0.362, 0, 1.45, 0.205, 1.88, petrol);
  m.box(1.65, 0.477, 0, 1.18, 0.026, 1.21, 0x297986);
  m.box(-1.68, 0.22, 0, 1.83, 0.16, 1.76, 0x253741);
  // Ribbed bed, raised rails, and a contrasting top on the cab.
  for (let i = -5; i <= 5; i++)
    m.box(-1.65, 0.31, i * 0.121, 1.58, 0.025, 0.052, 0x48515a);
  m.box(-0.74, 0.47, 0, 0.135, 0.35, 1.86, petrol);
  m.box(0.007, 1.066, 0, 1.41, 0.092, 1.69, petrol);
  m.box(0.007, 1.116, 0, 1.31, 0.024, 1.57, ivory);
  m.box(-0.676, 0.767, 0, 0.064, 0.533, 1.64, petrol);
  m.box(-0.711, 0.804, 0, 0.012, 0.39, 1.46, 0x1b2e3e);
  m.box(-0.72, 0.839, 0, 0.011, 0.222, 1.38, 0x466776);
  m.box(-0.725, 0.834, 0, 0.012, 0.373, 0.046, charcoal);
  m.box(-0.731, 1.05, 0, 0.04, 0.058, 0.51, 0xef4836);
  m.quad(
    [0.64, 1.05, -0.8],
    [0.64, 1.05, 0.8],
    [1.18, 0.44, 0.91],
    [1.18, 0.44, -0.91],
    0x384759,
  );

  for (const s of [-1, 1]) {
    const panel = (x: number, y: number): Point => [
      x,
      y,
      s * (0.935 - (y - 0.45) * 0.15),
    ];
    m.quad(
      panel(-0.7, 0.45),
      panel(-0.67, 1.045),
      panel(0.66, 1.045),
      panel(1.2, 0.45),
      petrol,
    );
    const glass = (x: number, y: number): Point => [
      x,
      y,
      panel(x, y)[2] + s * 0.012,
    ];
    m.quad(
      glass(-0.51, 0.59),
      glass(-0.57, 0.988),
      glass(-0.24, 0.988),
      glass(-0.24, 0.59),
      0x1a3241,
    );
    m.quad(
      glass(-0.16, 0.52),
      glass(-0.16, 0.988),
      glass(0.589, 0.988),
      glass(1.03, 0.52),
      0x24404e,
    );
    m.quad(
      glass(-0.16, 0.8),
      glass(-0.16, 0.988),
      glass(0.589, 0.988),
      glass(0.77, 0.8),
      0x587986,
    );
    m.box(0.862, 0.574, s * 1.004, 0.182, 0.13, 0.243, charcoal);
    m.box(0.773, 0.574, s * 1.045, 0.014, 0.087, 0.13, steel);
    m.box(-1.644, 0.445, s * 0.877, 1.87, 0.3, 0.157, petrol);
    m.box(-1.633, 0.599, s * 0.877, 1.895, 0.049, 0.18, charcoal);
    m.box(0.047, 0.105, s * 0.79, 1.934, 0.69, 0.314, petrol);
    m.box(-0.642, 0.104, s * 0.954, 0.018, 0.65, 0.013, 0x143746);
    m.box(-0.064, 0.369, s * 0.961, 0.229, 0.054, 0.037, charcoal);
    m.box(-0.008, -0.245, s * 0.936, 1.92, 0.082, 0.182, charcoal);
    m.box(-0.04, -0.002, s * 0.954, 1.914, 0.049, 0.012, gold);
    for (const axle of [-1.55, 1.55]) {
      // Flared wheel arches follow the tyre with room for full compression.
      const arch = (i: number, r: number, z: number): Point => [
        axle + r * Math.cos((i * Math.PI) / 12),
        -0.155 + r * Math.sin((i * Math.PI) / 12),
        z * s,
      ];
      for (let i = 0; i < 12; i++) {
        const a = arch(i, 0.524, 0.954),
          b = arch(i + 1, 0.524, 0.954);
        m.quad(
          a,
          b,
          [b[0], 0.422, s * 0.954],
          [a[0], 0.422, s * 0.954],
          petrol,
        );
        m.quad(arch(i, 0.49, 1.013), arch(i + 1, 0.49, 1.013), b, a, 0x384456);
        m.quad(
          arch(i, 0.49, 1.013),
          arch(i + 1, 0.49, 1.013),
          arch(i + 1, 0.49, 0.617),
          arch(i, 0.49, 0.617),
          charcoal,
        );
      }
    }
    m.box(-2.328, 0.141, s * 0.84, 0.51, 0.585, 0.227, petrol);
    m.box(2.193, 0.139, s * 0.817, 0.268, 0.504, 0.255, petrol);
    m.box(2.332, 0.323, s * 0.744, 0.073, 0.152, 0.381, ivory);
  }

  m.box(2.32, 0.128, 0, 0.079, 0.487, 1.876, charcoal);
  for (let i = 0; i < 3; i++)
    m.box(2.367, 0.07 * i, 0, 0.032, 0.029, 1.4 - i * 0.124, steel);
  m.box(2.35, -0.153, 0, 0.121, 0.137, 1.96, steel);
  m.box(-2.521, 0.224, 0, 0.146, 0.707, 1.91, petrol);
  m.box(-2.586, 0.328, 0, 0.04, 0.293, 1.685, 0x134455);
  m.box(-2.611, 0.224, 0, 0.02, 0.033, 1.45, gold);
  m.box(-2.606, 0.406, 0, 0.031, 0.083, 0.423, charcoal);
  m.box(-2.611, 0.067, 0, 0.018, 0.14, 0.481, ivory);
  m.box(-2.531, -0.13, 0, 0.207, 0.142, 2.02, charcoal);
  m.box(-2.636, -0.13, 0, 0.028, 0.071, 1.31, steel);
  for (const s of [-1, 1]) {
    m.box(-2.592, 0.25, s * 0.827, 0.052, 0.579, 0.22, charcoal);
    for (const i of [0, 1]) {
      const light = (y: number, z: number): Point => [
        -2.625,
        y,
        s * (z + 0.028 * i),
      ];
      const y = 0.314 - 0.191 * i;
      m.quad(
        light(y, 0.735),
        light(y, 0.866),
        light(y + 0.169, 0.924),
        light(y + 0.169, 0.793),
        i ? 0xff7738 : 0xff3635,
      );
    }
    m.box(-2.621, 0.062, s * 0.829, 0.019, 0.042, 0.118, ivory);
    m.box(-2.633, -0.13, s * 0.839, 0.03, 0.043, 0.155, 0xfc4727);
    m.box(-2.084, -0.226, s * 0.833, 0.043, 0.151, 0.277, charcoal);
  }
  return m.vertices();
}

function wheel() {
  const m = new Geometry();
  const polar = (u: number, r: number, z: number): Point => [
    r * Math.cos(u * tau),
    r * Math.sin(u * tau),
    z,
  ];
  for (let i = 0; i < 28; i++) {
    const u = i / 28,
      v = (i + 1) / 28;
    m.quad(
      polar(u, 0.397, -0.111),
      polar(u, 0.397, 0.111),
      polar(v, 0.397, 0.111),
      polar(v, 0.397, -0.111),
      i % 2 ? 0x202129 : 0x323441,
    );
    for (const s of [-1, 1]) {
      const band = (
        a: number,
        b: number,
        r: number,
        h: number,
        t: number,
        k: number,
        c: number,
      ) =>
        m.quad(
          polar(a, r, s * h),
          polar(b, r, s * h),
          polar(b, t, s * k),
          polar(a, t, s * k),
          c,
        );
      band(u, v, 0.397, 0.111, 0.352, 0.135, i % 2 ? 0x323541 : 0x252631);
      band(u, v, 0.352, 0.135, 0.236, 0.135, 0x20222d);
      band(u, v, 0.236, 0.135, 0.212, 0.14, steel);
      m.tri(
        polar(u, 0.212, 0.14 * s),
        polar(v, 0.212, 0.14 * s),
        [0, 0, 0.14 * s],
        0x151721,
      );
      if (i % 4 === 0) {
        band(u, v, 0.215, 0.141, 0.07, 0.159, ivory);
        m.tri(
          polar(u, 0.083, 0.16 * s),
          polar(u + 1 / 7, 0.083, 0.16 * s),
          [0, 0, 0.16 * s],
          gold,
        );
      }
    }
  }
  return m.vertices();
}

function desert(sand: Sand) {
  const m = new Geometry();
  const soft = sand === "soft";
  let seed = 534;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const surface = (x: number, z: number): Point => [x, height(x) + 0.009, z];
  const drawRock = (x: number, z: number, r: number) => {
    const y = height(x),
      w = r * (0.5 + rand());
    const edge = (angle: number, h: number, scale: number): Point => [
      x + Math.cos(angle) * r * scale,
      y + h,
      z + Math.sin(angle) * w * scale,
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6,
        b = ((i + 1) * tau) / 6;
      m.quad(
        edge(a, -0.42 * r, 1.34),
        edge(b, -0.42 * r, 1.34),
        edge(b, r * 0.52, 0.57),
        edge(a, r * 0.52, 0.57),
        0xac6145,
        0.69 + 0.26 * Math.sin(a + 0.54),
      );
      m.tri(
        edge(a, r * 0.52, 0.57),
        edge(b, r * 0.52, 0.57),
        [x, y + r * 0.67, z],
        0xe69362,
        0.9 + rand() * 0.1,
      );
      const shadow = (angle: number) =>
        surface(
          x + Math.cos(angle) * r * 1.14,
          z + Math.sin(angle) * w - w * 0.6,
        );
      m.tri(surface(x, z), shadow(a), shadow(b), 0xba693f);
    }
  };
  for (let x = -22; x < 184; x++) {
    // The full playable corridor follows the same height as wheel contact.
    const light = 0.92 + 0.07 * Math.cos(0.07 * x);
    for (const s of [-1, 1]) {
      const vertex = (t: number, d: number): Point => {
        const blend = Math.min(1, Math.max(0, (d - 8) / 19));
        return [
          t,
          height(t) * (1 - blend) +
            blend *
              (3.8 +
                3 * Math.sin(0.11 * t + 0.22 * d * s) +
                1.2 * Math.sin(0.27 * t - 0.18 * d)),
          s * d,
        ];
      };
      const widths = [0, 5, 8, 11, 15, 20, 27, 34, 41, 52, 68, 92, 130];
      for (let j = 1; j < widths.length; j++) {
        const a = vertex(x, widths[j - 1]),
          b = vertex(x + 1, widths[j - 1]),
          c = vertex(x + 1, widths[j]),
          d = vertex(x, widths[j]);
        const shade = light + (a[1] - d[1]) * 0.031 * s;
        m.quad(a, b, c, d, soft ? 0xf9b667 : 0xffc97e, Math.min(1, shade));
      }
      if (x > finish + 15) continue;
      if (rand() < 0.24)
        drawRock(x, s * (3.9 + rand() * 2.9), 0.145 + rand() ** 2 * 0.91);
      if (!soft) {
        const rut = (t: number, z: number) =>
          surface(t, s * (z + 0.07 * Math.sin(t * 0.25)));
        m.quad(
          rut(x, 0.704),
          rut(x, 0.975),
          rut(x + 1, 0.975),
          rut(x + 1, 0.704),
          0xe8984b,
          0.99 + rand() * 0.01,
        );
      }
      for (let i = 0; i < 4; i++) {
        const t = x + rand(),
          z = s * (soft ? rand() * 5 : 1.55 + rand() * 3);
        m.tri(
          surface(t, z),
          surface(t + 0.081, z - 0.14 * s),
          surface(t + 0.215, z + s * (0.24 + rand())),
          i % 2 ? 0xffce81 : 0xe8934b,
          light,
        );
      }
    }
  }
  // Layered horizon ridgelines beyond the run-out.
  for (let layer = 0; layer < 3; layer++) {
    const ridge = (i: number, top: boolean): Point => [
      143 + 21 * layer + Math.sin(i) * 4,
      top
        ? 8 +
          layer * 7 +
          Math.sin(i * 0.57 + layer * 2) * 4 +
          Math.sin(i * 1.4) * 1.3
        : -5,
      i * 6,
    ];
    for (let i = -42; i < 42; i++) {
      m.quad(
        ridge(i, false),
        ridge(i, true),
        ridge(i + 1, true),
        ridge(i + 1, false),
        [0xe4965f, 0xe99d80, 0xeab7a1][layer],
      );
    }
  }
  return m.vertices();
}

const gates = [16, crest, 76, finish];
function flags(x: number) {
  const m = new Geometry();
  for (const s of [-1, 1]) {
    const z = 2.78 * s,
      y = height(x);
    const gate = x === finish || x === crest,
      h = gate ? 3.5 : 1.76;
    m.box(x, y + h / 2, z, 0.067, h, 0.067, charcoal);
    m.box(x, y + 0.58, z, 0.079, 0.55, 0.079, ivory);
    if (x === finish) {
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 3; j++) {
          const cell = (u: number, v: number): Point => [
            x - 0.061,
            y + h - u * 0.315,
            z + s * v * 0.29,
          ];
          m.quad(
            cell(i, j),
            cell(i + 1, j),
            cell(i + 1, j + 1),
            cell(i, j + 1),
            (i + j) % 2 ? ivory : charcoal,
          );
        }
    } else {
      const pennant = (u: number, v: number, offset = 0): Point => [
        x - 0.055 - offset,
        y + h - v,
        z + s * u,
      ];
      const w = gate ? 1.54 : 1;
      m.tri(
        pennant(0, 0),
        pennant(0, 0.66 * w),
        pennant(w, 0.28 * w),
        gate ? 0xc02835 : 0x12526a,
      );
      m.tri(
        pennant(0.14, 0.16 * w, 0.032),
        pennant(0.14, 0.48 * w, 0.032),
        pennant(0.55 * w, 0.28 * w, 0.032),
        ivory,
      );
    }
  }
  return m.vertices();
}

function shade() {
  const m = new Geometry();
  // Encode x² in the unused vertical coordinate for a curved projection.
  const edge = (i: number, side: number): Point => {
    const x = (i / 12 - 0.5) * 4.74;
    return [x, x * x, side * (1.204 - 0.39 * (Math.abs(x) / 2.37) ** 6)];
  };
  for (let i = 0; i < 12; i++)
    m.quad(edge(i, 1), edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), 0x935035);
  return m.vertices();
}

export function meshes(sand: Sand): Float32Array[] {
  const tyre = wheel();
  return [
    desert(sand),
    pickup(),
    tyre,
    tyre,
    tyre,
    tyre,
    shade(),
    ...gates.map(flags),
  ];
}

type Mat = Float32Array;
function multiply(a: Mat, b: Mat) {
  const out = new Float32Array(16);
  for (let i = 0; i < 16; i++) {
    const j = i % 4,
      k = i - j;
    out[i] =
      a[j] * b[k] +
      a[j + 4] * b[k + 1] +
      a[j + 8] * b[k + 2] +
      a[j + 12] * b[k + 3];
  }
  return out;
}
function pose(x: number, y: number, z: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

export function viewProjection(state: Drive, aspect: number) {
  const { x } = state;
  const wide = Math.min(1, Math.max(0, (aspect - 0.52) / 0.75));
  const yaw = 0.23 + wide * 0.41;
  const distance = 9.35 - wide * 1.52;
  const grade = Math.atan((height(x + 8) - height(x - 8)) / 16);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const eyeX = x - distance * c,
    eyeZ = distance * s;
  const eyeY = Math.max(
    height(eyeX) + 1.39,
    height(x) + 3.18 - wide * 0.61 + (height(eyeX) - height(x)) * 0.88,
  );
  const pitch =
    Math.atan2(eyeY - height(x) - 0.75, distance) -
    0.153 +
    wide * 0.033 +
    grade * (0.075 + wide * 0.033);
  const a = Math.cos(pitch),
    b = Math.sin(pitch);
  const view = new Float32Array([
    s,
    c * b,
    -c * a,
    0,
    0,
    a,
    b,
    0,
    c,
    -s * b,
    s * a,
    0,
    0,
    0,
    0,
    1,
  ]);
  const f = 1 / Math.tan(0.535 - wide * 0.125);
  const near = 0.18,
    far = 340;
  const projection = new Float32Array([
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    -0.055,
    0,
    (far + near) / (near - far),
    -1,
    0,
    0,
    (2 * near * far) / (near - far),
    0,
  ]);
  return multiply(projection, multiply(view, pose(-eyeX, -eyeY, -eyeZ, 0)));
}

export function matrices(state: Drive, aspect: number): Mat[] {
  const vp = viewProjection(state, aspect);
  const { x, y, pitch, front, rear } = state;
  const body = multiply(vp, pose(x, y, 0, pitch));
  const result = [vp, body];
  for (const axle of [front, rear]) {
    for (const sign of [-1, 1]) {
      const local = pose(
        axle === front ? 1.55 : -1.55,
        axle.compression - 0.472625,
        sign * 0.85,
        -axle.angle,
      );
      result.push(multiply(body, local));
    }
  }
  const yFloor = height(x);
  const reach = 2.37;
  const lo = height(x - reach),
    hi = height(x + reach);
  const shadow = pose(x, yFloor + 0.021, -0.245, 0);
  shadow[1] = (hi - lo) / (2 * reach);
  shadow[5] = (hi + lo - 2 * yFloor) / (2 * reach ** 2);
  result.push(multiply(vp, shadow));
  // Sink passed posts before the offset chase camera crosses their line.
  for (const gate of gates) {
    const drop = Math.min(1, Math.max(0, (x - gate - 0.6) / 1.35));
    result.push(drop === 0 ? vp : multiply(vp, pose(0, -4 * drop, 0, 0)));
  }
  return result;
}
