export type Point = [number, number, number];
export type Ring = [y: number, rx: number, rz: number, x?: number, z?: number];
export type Triangle = [Point, Point, Point, string];
export type Mesh = Triangle[];
export function diff(a: Point, b: Point): Point {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function cross(a: Point, b: Point): Point {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function unit([x, y, z]: Point): Point {
  const d = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / d, y / d, z / d];
}
function join(rows: Point[][], color: string) {
  const mesh: Mesh = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i];
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length;
      mesh.push([a[j], a[k], b[j], color], [b[j], a[k], b[k], color]);
    }
  }
  return mesh;
}
export function loft(
  rings: Ring[],
  color: string,
  n = 32,
  warp?: (point: Point, t: number, i: number) => Point,
): Mesh {
  return join(
    rings.map(([y, w, d, x = 0, z = 0], i) =>
      Array.from({ length: n }, (_, j) => {
        const t = (2 * Math.PI * j) / n;
        const p: Point = [x + w * Math.sin(t), y, z + d * Math.cos(t)];
        return warp ? warp(p, t, i) : p;
      }),
    ),
    color,
  );
}
export function ellipsoid(
  [x, y, z]: Point,
  [w, h, d]: Point,
  color: string,
  n = 16,
): Mesh {
  const m = Math.max(4, Math.ceil(n / 2));
  return loft(
    Array.from({ length: m + 1 }, (_, i) => {
      const t = Math.PI * (i / m - 0.5);
      return [y + h * Math.sin(t), w * Math.cos(t), d * Math.cos(t), x, z];
    }),
    color,
    n,
  );
}
export function tube(
  path: Point[],
  radius: number,
  color: string,
  n = 8,
): Mesh {
  let u: Point = [0, 0, 1];
  return join(
    path.map(([x, y, z], i) => {
      const t = unit(
        diff(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]),
      );
      let v = cross(t, u);
      if (Math.hypot(...v) < 0.001)
        v = cross(t, Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
      v = unit(v);
      u = cross(v, t);
      return Array.from({ length: n }, (_, j): Point => {
        const a = (2 * Math.PI * j) / n,
          c = radius * Math.cos(a),
          s = radius * Math.sin(a);
        return [
          x + c * u[0] + s * v[0],
          y + c * u[1] + s * v[1],
          z + c * u[2] + s * v[2],
        ];
      });
    }),
    color,
  );
}
export function box([x, y, z]: Point, [w, h, d]: Point, color: string): Mesh {
  return loft(
    [
      [y - h / 2, 0, 0],
      [y - h / 2, w / 2, d / 2],
      [y + h / 2, w / 2, d / 2],
      [y + h / 2, 0, 0],
    ],
    color,
    4,
    ([a, b, c]) => [
      x + a + w * (d ? c / d : 0),
      b,
      z + c - d * (w ? a / w : 0),
    ],
  );
}
