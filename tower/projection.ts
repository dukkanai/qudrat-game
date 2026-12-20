import { png } from "../png";
import { BASE_WIDTH, BLOCK_WIDTH, type Balance, type Block } from "./physics";

// World axes are right, up and toward the front of the stack. The platform's
// top plane is y=0, shared with the centre-of-mass test in physics.ts.
export const rise = 42;
export const depth = 66;
export const plinth = 26;
const yaw = 0.36;
const pitch = 0.35;
const sy = Math.sin(yaw);
const cy = Math.cos(yaw);
const sp = Math.sin(pitch);
const cp = Math.cos(pitch);
type Box = { x: number; top: number; bottom: number; w: number; d: number };

function box(x: number, row: number): Box {
  return row < 0
    ? { x: 0, top: 0, bottom: -plinth, w: BASE_WIDTH / 2, d: depth / 2 + 8 }
    : {
        x,
        top: (row + 1) * rise,
        bottom: row * rise,
        w: BLOCK_WIDTH / 2,
        d: depth / 2,
      };
}

type Project = (x: number, y: number, z: number) => { x: number; y: number };

function bounds(project: Project, boxes: Box[]) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const b of boxes)
    for (const x of [b.x - b.w, b.x + b.w])
      for (const y of [b.bottom, b.top])
        for (const z of [-b.d, b.d]) {
          const p = project(x, y, z);
          left = Math.min(left, p.x);
          right = Math.max(right, p.x);
          top = Math.min(top, p.y);
          bottom = Math.max(bottom, p.y);
        }
  return { left, right, top, bottom };
}

// Fit both extremes of the next move, keeping the camera fixed during aiming.
export function camera(
  width: number,
  height: number,
  blocks: readonly Block[],
  reach = 0,
) {
  const boxes = [box(0, -1), ...blocks.map((b, i) => box(b.x, i))];
  if (reach) {
    const anchor = blocks[blocks.length - 1]?.x ?? 0;
    for (const x of [anchor - reach, anchor + reach])
      boxes.push(box(x, blocks.length));
  }
  const left = Math.min(...boxes.map((b) => b.x - b.w));
  const right = Math.max(...boxes.map((b) => b.x + b.w));
  const focusX = (left + right) / 2;
  const focusY = (boxes[boxes.length - 1].top - plinth) / 2;
  const distance =
    3.2 * Math.max(right - left, boxes[boxes.length - 1].top + plinth);
  const projectUnit = (x: number, y: number, z: number) => {
    x -= focusX;
    y -= focusY;
    const near = sy * x + cy * z;
    const inv = 1 / (distance - cp * near - sp * y);
    return { x: (cy * x - sy * z) * inv, y: (sp * near - cp * y) * inv };
  };
  const b = bounds(projectUnit, boxes);
  const headroom = reach ? Math.min(43, 26 + height * 0.05) : height * 0.06;
  const focal = Math.min(
    (width * (reach ? 0.88 : 0.8)) / (b.right - b.left),
    (height * 0.89 - headroom) / (b.bottom - b.top),
  );
  const ox = (width - (b.left + b.right) * focal) / 2;
  const oy = height * 0.89 - b.bottom * focal;
  function project(x: number, y: number, z = 0) {
    const p = projectUnit(x, y, z);
    return { x: ox + focal * p.x, y: oy + focal * p.y };
  }
  return {
    project,
    ox,
    oy,
    focal,
    width,
    height,
    eyeX: focusX + sy * cp * distance,
    eyeY: focusY + sp * distance,
    eyeZ: cy * cp * distance,
    density: Math.min(1.65, 510 / Math.max(width, height)),
  };
}

export type Camera = ReturnType<typeof camera>;

// Stop at the first floor contact, or freeze the explanation mid-fall when
// the joint is high. The visual pose never participates in scoring.
export function fallPose(
  cam: Camera,
  blocks: readonly Block[],
  balance: Balance,
) {
  const { joint, direction, pivotX } = balance;
  const pin = cam.project(pivotX, joint * rise, depth / 2);
  const floor = joint * rise + plinth;
  let angle = Math.PI * 0.4;
  const moving = blocks.slice(joint).map((b, i) => box(b.x, joint + i));
  for (const b of moving) {
    const arm = (b.x - pivotX) * direction + b.w;
    const dy = b.bottom - joint * rise;
    // At impact arm * sin(angle) - dy * cos(angle) equals the floor height.
    if (arm >= floor)
      angle = Math.min(
        angle,
        Math.atan2(dy, arm) + Math.asin(floor / Math.hypot(dy, arm)),
      );
  }
  // Fit the whole arc before playing the animation. In particular a tall
  // upper stack can reach past the viewport halfway through its rotation.
  const frame = bounds(cam.project, [
    box(0, -1),
    ...blocks.map((b, i) => box(b.x, i)),
  ]);
  for (let step = 1; step <= 16; step++) {
    const a = (angle * direction * step) / 16;
    const c = Math.cos(a),
      s = Math.sin(a);
    const b = bounds((x, y, z) => {
      const p = cam.project(x, y, z);
      return {
        x: pin.x + c * (p.x - pin.x) - s * (p.y - pin.y),
        y: pin.y + s * (p.x - pin.x) + c * (p.y - pin.y),
      };
    }, moving);
    frame.left = Math.min(frame.left, b.left);
    frame.right = Math.max(frame.right, b.right);
    frame.bottom = Math.max(frame.bottom, b.bottom);
    frame.top = Math.min(frame.top, b.top);
  }
  const { width, height } = cam;
  const scale = Math.min(
    1,
    (width * 0.92) / (frame.right - frame.left),
    (height * 0.89) / (frame.bottom - frame.top),
  );
  const pan = (lo: number, hi: number, size: number) => {
    const padding = size * (0.04 - (1 - scale) / 2);
    return Math.max(
      padding - lo * scale,
      Math.min(0, (size - hi) * scale - padding),
    );
  };
  return {
    degrees: (angle * 180) / Math.PI,
    scale,
    shiftX: pan(frame.left, frame.right, width),
    shiftY: pan(frame.top, frame.bottom, height),
  };
}

const materials = [0x294965, 0x37ddbc, 0xb59af4, 0xff8767];
const gold = 0xffcc68;
const edge = 0xfff7ce;
const midnight = 0x143155;

function tint(a: number, b: number, t: number) {
  const u = 1 - t;
  return (
    (((a >> 16) * u + (b >> 16) * t) << 16) |
    ((((a >> 8) & 255) * u + ((b >> 8) & 255) * t) << 8) |
    (((a & 255) * u + (b & 255) * t) | 0)
  );
}

// Coordinates in the hit face, measured in the same units as the support.
// The front carries one, two or three cut jewels to identify the mass.
function enamel(
  x: number,
  y: number,
  w: number,
  h: number,
  side: boolean,
  mass: number,
) {
  const lip = Math.min(w - Math.abs(x), y, h - y);
  let color = tint(materials[mass], midnight, 0.06 + 0.35 * (1 - y / h));
  if (!mass) {
    if (y > h - 4 || (y > 5 && y < 7)) color = gold;
    else if (y < 4) color = midnight;
    else if (!side && Math.abs(y - 14) + Math.abs(x) < 6) color = gold;
    else if (Math.abs(y - 14) < 0.6 && Math.abs(x) > 10 && Math.abs(x) < w - 9)
      color = 0xa68059;
  } else if (!side) {
    const spacing = 21;
    const dx =
      x - spacing * (Math.round(x / spacing + (mass - 1) / 2) - (mass - 1) / 2);
    const dy = y - h / 2;
    const cut = Math.abs(dx) + 0.8 * Math.abs(dy);
    if (Math.abs(x) < (mass * spacing) / 2 && cut < 9) {
      if (cut > 7) color = midnight;
      else if (dy > 0) color = dx > 0 ? gold : edge;
      else color = dx > 0 ? 0xcd762d : 0xf6ab47;
    } else if (lip > 4 && lip < 5.3) {
      color = tint(color, midnight, 0.35);
    }
  } else if (Math.abs(x) > w - 10 && Math.abs(x) < w - 7) color = gold;
  if (side) color = tint(color, midnight, 0.43);
  if (lip < 2.8)
    color =
      y > h - 2.8 || x < -w + 2.8
        ? tint(color, edge, side ? 0.18 : 0.48)
        : tint(color, midnight, 0.52);
  return color;
}

function lid(x: number, z: number, b: Box, mass: number, above?: number) {
  const lip = Math.min(b.w - Math.abs(x), b.d - Math.abs(z));
  let color = tint(materials[mass], 0xffffea, 0.42 - (0.18 * x) / b.w);
  if (lip < 2) color = mass ? tint(color, 0xffffff, 0.68) : edge;
  else if (!mass) {
    if (lip < 4) color = 0xc98e45;
    else if (Math.abs(x) < 1 || Math.abs(z) < 0.8) color = edge;
    else if (
      Math.abs(x - 10 * Math.round(x / 10)) < 0.8 &&
      Math.abs(z) > b.d - 10
    )
      color = gold;
  }
  if (above !== undefined) {
    // Key light from the upper left: project a cast shadow onto this plane.
    const d = Math.max(
      Math.abs(b.x + x - above - 8) - BLOCK_WIDTH / 2 - 8,
      Math.abs(z + 4) - depth / 2 - 4,
    );
    if (d < 7) color = tint(color, 0x0b2548, 0.46 * Math.min(1, (7 - d) / 9));
  }
  return color;
}

// Crop each object before encoding. A ray through the pinhole meets the
// nearest visible face at the last of the three entering planes. The camera
// stays above, right and in front of every box, so these are the +x/+y/+z
// planes. Increasing row order resolves occlusion between the stacked boxes.
export function raster(
  cam: Camera,
  row: number,
  cx: number,
  mass: number,
  above?: number,
  ghost = false,
) {
  const b = box(cx, row);
  const rect = bounds(cam.project, [b]);
  const start = Math.floor(rect.left);
  const top = Math.floor(rect.top);
  const width = Math.ceil(rect.right) - start;
  const height = Math.ceil(rect.bottom) - top;
  const w = Math.ceil(width * cam.density);
  const h = Math.ceil(height * cam.density);
  const stride = 4 * w + 1;
  const raw = new Uint8Array(h * stride);
  for (let j = 0; j < h; j++) {
    const v = (cam.oy - top - ((j + 0.5) * height) / h) / cam.focal;
    const vz = cp + sp * v;
    const vy = sp - cp * v;
    const ty = (cam.eyeY - b.top) / vy;
    for (let i = 0; i < w; i++) {
      const u = (start + ((i + 0.5) * width) / w - cam.ox) / cam.focal;
      const vx = sy * vz - cy * u;
      const vzWorld = cy * vz + sy * u;
      const tx = (cam.eyeX - cx - b.w) / vx;
      const tz = (cam.eyeZ - b.d) / vzWorld;
      const t = Math.max(tx, ty, tz);
      const x = cam.eyeX - t * vx - cx;
      const y = cam.eyeY - t * vy - b.bottom;
      const z = cam.eyeZ - t * vzWorld;
      if (x < -b.w || y < 0 || z < -b.d) continue;
      const color =
        t === ty
          ? lid(x, z, b, mass, above)
          : t === tz
            ? enamel(x, y, b.w, b.top - b.bottom, false, mass)
            : enamel(-z, y, b.d, b.top - b.bottom, true, mass);
      const offset = j * stride + 1 + i * 4;
      const rim =
        ghost &&
        Number(b.w - Math.abs(x) < 2.6) +
          Number(b.d - Math.abs(z) < 2.6) +
          Number(Math.min(y, rise - y) < 2.6) >=
          2;
      const rgb = rim ? 0xf3fffb : color;
      raw[offset] = rgb >> 16;
      raw[offset + 1] = rgb >> 8;
      raw[offset + 2] = rgb;
      raw[offset + 3] = ghost && !rim ? 175 : 255;
    }
  }
  return { uri: png(w, h, raw, true), style: { start, top, width, height } };
}

// The card, compact question and expanded play area alternate frequently.
// Cache only three static RGB images, evicting old sizes on rotation.
const skies = new Map<string, string>();
export function skyline(width: number, height: number) {
  const scale = Math.min(1.3, 380 / Math.max(width, height));
  const w = Math.ceil(width * scale);
  const h = Math.ceil(height * scale);
  const key = w + "x" + h;
  const cached = skies.get(key);
  if (cached) skies.delete(key);
  const uri = cached ?? paintSky(w, h);
  skies.set(key, uri);
  if (skies.size > 3) skies.delete(skies.keys().next().value!);
  return uri;
}

function paintSky(w: number, h: number) {
  const stride = 3 * w + 1;
  const raw = new Uint8Array(h * stride);
  function put(x: number, y: number, color: number) {
    const offset = y * stride + 1 + x * 3;
    raw[offset] = color >> 16;
    raw[offset + 1] = color >> 8;
    raw[offset + 2] = color;
  }
  const radius = Math.min(w, h) * 0.057;
  for (let i = 0; i < w; i++) {
    const u = i / w;
    const peaks = 0.58 + 0.09 * Math.sin(u * 5 - 1) + 0.03 * Math.sin(u * 22);
    const ridge = 0.7 - 0.08 * Math.cos(u * 9 + 1);
    const dunes = 0.77 + 0.05 * Math.sin(u * 6.3 - 0.5);
    for (let j = 0; j < h; j++) {
      const v = j / h;
      const x = (i - 0.15 * w) / radius;
      const y = (j - 0.18 * h) / radius;
      const r2 = x * x + y * y;
      let color = tint(0x0b1c38, 0x318e99, Math.min(1, v * 1.4));
      if (r2 < 64) color = tint(color, gold, 0.21 / (1 + 0.22 * r2));
      if (r2 < 1 && (x - 0.41) ** 2 + (y + 0.26) ** 2 > 0.85) color = edge;
      if (v > peaks) color = tint(0x236076, 0x398d8a, (v - peaks) * 1.6);
      if (v > ridge) color = tint(0x194358, 0x378181, (v - ridge) * 1.7);
      if (v > dunes) color = tint(0x113347, 0x215564, (v - dunes) * 2.8);
      if (v > 0.85) color = tint(0x183e54, 0x0a2039, (v - 0.85) / 0.15);
      put(i, j, color);
    }
  }
  for (let i = 1; i < 53; i++) {
    const x = Math.floor(w * ((i * 0.618034) % 1));
    const y = Math.floor(h * (0.03 + 0.43 * ((i * i * 0.7141) % 1)));
    if (Math.hypot(x - 0.15 * w, y - 0.18 * h) < radius * 1.6) continue;
    const size = i % 8 ? 0 : Math.round(radius / 6);
    for (let d = -size; d <= size; d++) {
      const color = size ? (d ? 0x91cfcb : edge) : 0x689ba8;
      if (x + d >= 0 && x + d < w) put(x + d, y, color);
      if (y + d >= 0 && y + d < h) put(x, y + d, color);
    }
  }
  return png(w, h, raw);
}
