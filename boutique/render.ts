import {
  box,
  cross,
  diff,
  ellipsoid,
  loft,
  Mesh,
  Point,
  tube,
  unit,
} from "./geometry";
import { garment, hasOuterLayer } from "./garments";

const brass = "#eeb878";
function form(): Mesh {
  const ivory = "#e9e9ef";
  const mesh = loft(
    [
      [75, 0, 0],
      [76, 6, 6],
      [81, 16, 10],
      [86, 18, 11],
      [93, 15, 10],
      [101, 12, 9],
      [107, 13, 9],
      [123, 17, 11],
      [129, 18, 9],
      [135, 19, 8],
      [140, 5, 5],
      [147, 5, 5],
      [147, 0, 0],
    ],
    ivory,
  );
  mesh.push(
    ...loft(
      [
        [146, 5.2, 5.2],
        [147, 5.2, 5.2],
        [147, 0, 0],
      ],
      brass,
    ),
  );
  for (const s of [-1, 1]) {
    mesh.push(
      ...loft(
        [
          [72, 0, 0, 28 * s],
          [74, 3, 3, 28 * s],
          [88, 3.3, 3.3, 26 * s],
          [102, 4, 4, 24 * s],
          [132, 5, 5, 20 * s],
          [135, 4, 4, 19 * s],
          [136, 0, 0, 17 * s],
        ],
        ivory,
        16,
      ),
      ...loft(
        [
          [4, 3, 4, 10 * s],
          [9, 3, 4, 10 * s],
          [32, 5.4, 6, 10 * s],
          [48, 5, 6, 10 * s],
          [76, 8, 9, 9 * s],
          [84, 7, 8, 9 * s],
          [85, 0, 0, 9 * s],
        ],
        ivory,
        16,
      ),
      ...ellipsoid([10 * s, 4, 4], [4, 4, 11], ivory),
    );
  }
  return mesh;
}
function room(): Mesh {
  const mesh: Mesh = [
    ...box([0, 95, -90], [300, 230, 3], "#a47685"),
    ...box([0, -10, 0], [300, 4, 200], "#e8c1be"),
    ...loft(
      [
        [-8, 44, 44],
        [-6, 44, 44],
        [-6, 0, 0],
      ],
      brass,
      56,
    ),
    ...loft(
      [
        [-6, 43, 43],
        [-1, 43, 43],
        [-1, 0, 0],
      ],
      "#714860",
      56,
    ),
    ...loft(
      [
        [-2, 43.2, 43.2],
        [0, 43.2, 43.2],
        [0, 0, 0],
      ],
      "#ffe0b9",
      56,
    ),
    ...ellipsoid([2, 0.06, -2], [27, 0.08, 16], "#ca9d93", 24),
  ];
  const arch: Point[] = [[-64, -8, -83]];
  for (let j = 0; j <= 40; j++) {
    const t = (Math.PI * j) / 40;
    const p: Point = [-64 * Math.cos(t), 109 + 64 * Math.sin(t), -83],
      last = arch[arch.length - 1];
    mesh.push([[0, -8, -83], last, p, "#d7adad"]);
    arch.push(p);
  }
  mesh.push([[0, -8, -83], arch[arch.length - 1], [64, -8, -83], "#d7adad"]);
  arch.push([64, -8, -83]);
  mesh.push(
    ...tube(arch, 1.3, brass),
    ...tube(
      arch.map(([x, y, z]) => [x * 0.94, y * 0.975, z + 0.1]),
      0.5,
      "#fff2d6",
    ),
  );
  for (const s of [-1, 1]) {
    const x = 72 * s,
      z = -48;
    mesh.push(...box([x, 77, z - 5], [31, 172, 3], "#81546a"));
    for (const side of [-15, 15])
      mesh.push(...box([x + side, 77, z], [1.3, 172, 18], brass));
    for (let i = 0; i < 4; i++) {
      const y = 18 + i * 39;
      mesh.push(...box([x, y, z], [31, 2, 19], brass));
      if ((i + (s + 1) / 2) % 2) {
        mesh.push(
          ...box(
            [x, y + 8, z + 4],
            [18, 14, 8],
            i === 1 ? "#87acac" : "#df9884",
          ),
          ...tube(
            [
              [x - 5, y + 15, z + 4],
              [x - 4, y + 21, z + 4],
              [x, y + 23, z + 4],
              [x + 4, y + 21, z + 4],
              [x + 5, y + 15, z + 4],
            ],
            0.85,
            brass,
          ),
          ...box([x, y + 10, z + 8], [4, 3, 2], brass),
        );
      } else {
        for (let k = 0; k < 3; k++)
          mesh.push(
            ...box(
              [x + k - 1, y + 3 + k * 4, z + 3],
              [21 - k, 4, 10],
              ["#bc7e91", "#ffe6d0", "#78909c"][k],
            ),
          );
      }
    }
    mesh.push(
      ...tube(
        [
          [x, 185, z],
          [x, 155, z],
        ],
        0.6,
        brass,
      ),
      ...ellipsoid([x, 150, z], [6, 7, 6], "#fff4bf"),
    );
  }
  return mesh;
}
type Selection = { id: number; variant: number };
// Only the default fixed camera shares a frame. Draw rotating geometry into copies.
const studioWidth = 336,
  studioHeight = 400;
let backdrop: { raw: Uint8Array; depth: Float32Array } | undefined;
let mannequin: Mesh | undefined;
export function render(
  pieces: Selection[],
  angle: number,
  width = studioWidth,
  height = studioHeight,
  thumbnail = false,
) {
  const clothes: Mesh = [];
  const outerLayer = pieces.some(({ id }) => hasOuterLayer(id));
  for (const piece of pieces)
    for (const triangle of garment(piece.id, piece.variant, outerLayer))
      clothes.push(triangle);
  let center: Point = [0, 72, 0],
    distance = 355,
    focal = Math.min(height * 1.89, width * 3.1);
  if (thumbnail && clothes.length) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const [a, b, c] of clothes)
      for (const p of [a, b, c])
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], p[i]);
          hi[i] = Math.max(hi[i], p[i]);
        }
    center = [(hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, (hi[2] + lo[2]) / 2];
    distance = 4 * Math.max(1, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    focal = 3.15 * Math.min(width, height);
  }
  const standard =
    !thumbnail && width === studioWidth && height === studioHeight;
  const cached = standard ? backdrop : undefined;
  const depth = cached
    ? cached.depth.slice()
    : new Float32Array(width * height);
  const stride = 1 + 3 * width,
    raw = cached ? cached.raw.slice() : new Uint8Array(height * stride);
  if (!cached) {
    raw.fill(246);
    for (let y = 0; y < height; y++) raw[y * stride] = 0;
  }
  function draw(mesh: Mesh, degrees: number) {
    const theta = (degrees * Math.PI) / 180,
      c = Math.cos(theta),
      s = Math.sin(theta);
    const projected = new Map<Point, Point>();
    function project(point: Point): Point {
      const prior = projected.get(point);
      if (prior) return prior;
      const [x, y, z] = diff(point, center);
      const rz = c * z - s * x,
        inv = 1 / (distance - rz * 0.995 - y * 0.1);
      const p: Point = [
        width * 0.5 + focal * (x * c + z * s) * inv,
        height * 0.5 - focal * (y * 0.995 - rz * 0.1) * inv,
        inv,
      ];
      projected.set(point, p);
      return p;
    }
    for (const [a, b, d, color] of mesh) {
      const [x, y, z] = project(a),
        [x1, y1, z1] = project(b),
        [x2, y2, z2] = project(d);
      const left = Math.max(0, Math.ceil(Math.min(x, x1, x2))),
        right = Math.min(width - 1, Math.floor(Math.max(x, x1, x2)));
      const top = Math.max(0, Math.ceil(Math.min(y, y1, y2))),
        bottom = Math.min(height - 1, Math.floor(Math.max(y, y1, y2)));
      const dx = x1 - x,
        dy = y1 - y,
        ex = x2 - x,
        ey = y2 - y,
        area = dx * ey - dy * ex;
      if (left > right || top > bottom || Math.abs(area) < 1e-8) continue;
      const [nx, ny, nz] = unit(cross(diff(b, a), diff(d, a)));
      const side = area > 0 ? -1 : 1;
      const light =
        0.64 +
        0.49 *
          Math.max(
            0,
            side *
              (0.66 * (c * nz - s * nx) + 0.57 * ny - 0.49 * (c * nx + s * nz)),
          );
      const rgb = parseInt(color.slice(1), 16);
      const r = Math.min(255, (rgb >> 16) * light),
        g = Math.min(255, ((rgb >> 8) & 255) * light),
        bl = Math.min(255, (rgb & 255) * light);
      // Reciprocal camera depth is linear in screen-space barycentric coordinates.
      for (let v = top; v <= bottom; v++)
        for (let u = left; u <= right; u++) {
          const p = ((u - x) * ey - (v - y) * ex) / area,
            q = ((v - y) * dx - (u - x) * dy) / area;
          if (p < -0.00001 || q < -0.00001 || p + q > 1.00001) continue;
          const t = z + (z1 - z) * p + (z2 - z) * q,
            index = v * width + u;
          if (t < depth[index]) continue;
          depth[index] = t;
          const offset = v * stride + 1 + 3 * u;
          raw[offset] = r;
          raw[offset + 1] = g;
          raw[offset + 2] = bl;
        }
    }
  }
  if (!thumbnail) {
    if (!cached) {
      draw(room(), 0);
      if (standard) backdrop = { raw: raw.slice(), depth: depth.slice() };
    }
    draw((mannequin ??= form()), angle);
  }
  draw(clothes, angle);
  return png(width, height, raw);
}

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
// RGB PNG with stored DEFLATE blocks. No browser canvas or Node globals on mobile.
function png(w: number, h: number, raw: Uint8Array) {
  const data = new Uint8Array(
    63 + raw.length + 5 * Math.ceil(raw.length / 65535),
  );
  data.set([137, 80, 78, 71, 13, 10, 26, 10]);
  let pos = 8;
  const word = (n: number) => {
    data[pos++] = n >>> 24;
    data[pos++] = n >>> 16;
    data[pos++] = n >>> 8;
    data[pos++] = n;
  };
  function chunk(name: string, write: () => void) {
    const start = pos + 4;
    pos = start;
    for (let i = 0; i < 4; i++) data[pos++] = name.charCodeAt(i);
    write();
    let crc = -1;
    for (let i = start; i < pos; i++)
      crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255];
    const end = pos;
    pos = start - 4;
    word(end - start - 4);
    pos = end;
    word(~crc);
  }
  chunk("IHDR", () => {
    word(w);
    word(h);
    data.set([8, 2, 0, 0, 0], pos);
    pos += 5;
  });
  chunk("IDAT", () => {
    data[pos++] = 120;
    data[pos++] = 1;
    let a = 1,
      b = 0;
    for (let start = 0; start < raw.length; start += 65535) {
      const end = Math.min(raw.length, start + 65535);
      const n = end - start;
      data[pos++] = +(end === raw.length);
      data[pos++] = n;
      data[pos++] = n >>> 8;
      data[pos++] = ~n;
      data[pos++] = ~n >>> 8;
      data.set(raw.subarray(start, end), pos);
      pos += n;
      // Even at 65535 bytes the Adler sums fit exactly in a JS number.
      for (let i = start; i < end; i++) {
        a += raw[i];
        b += a;
      }
      a %= 65521;
      b %= 65521;
    }
    word((b << 16) | a);
  });
  chunk("IEND", () => {});
  return encode(data);
}

const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const pairs = Array.from(
  { length: 4096 },
  (_, i) => alphabet[i >>> 6] + alphabet[i & 63],
);
function encode(data: Uint8Array) {
  const blocks = ["data:image/png;base64,"];
  // Bound the temporary array even for large frames, without relying on btoa.
  const buffer: string[] = [];
  let i = 0;
  while (i + 2 < data.length) {
    const end = Math.min(i + 3 * 2048, data.length - 2);
    buffer.length = 0;
    for (; i < end; i += 3) {
      const n = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      buffer.push(pairs[n >>> 12], pairs[n & 4095]);
    }
    blocks.push(buffer.join(""));
  }
  if (i < data.length) {
    const n = (data[i] << 16) | (data[i + 1] << 8);
    blocks.push(
      pairs[n >>> 12],
      i + 1 < data.length ? alphabet[(n >>> 6) & 63] : "=",
      "=",
    );
  }
  return blocks.join("");
}
