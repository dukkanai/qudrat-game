import { catalog, cuts, variants } from "./catalog";
import {
  loft,
  ellipsoid,
  tube,
  type Mesh,
  type Point,
  type Ring,
} from "./geometry";

const gold = "#eac27d",
  pearl = "#fff5df";
const sides = [-1, 1];
const { sin, cos, PI } = Math;
function tint(color: string, amount: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const v = parseInt(color.slice(i, i + 2), 16);
        return Math.round(v + (255 - v) * amount)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

// A scarf or cape needs more clearance than the basic bodice.
export function hasOuterLayer(id: number) {
  const { slot } = catalog[id];
  if (slot === "scarf") return true;
  if (slot !== "top" && slot !== "dress" && slot !== "abaya") return false;
  const count = slot === "abaya" ? 8 : 6;
  return cuts[id] % count === 3 || Math.floor(cuts[id] / count) === 5;
}

export function garment(id: number, variant: number, outerLayer = false): Mesh {
  const { slot } = catalog[id],
    cut = cuts[id],
    color = variants[variant].color;
  const face = tint(color, 0.26),
    edge = variant % 3 === 1 ? pearl : gold;
  const mesh: Mesh = [];
  function add(...parts: Mesh[]) {
    for (const p of parts) mesh.push(...p);
  }
  function gem(at: Point, size: Point, c = edge) {
    add(ellipsoid(at, size, c, 8));
  }
  function cloth(rings: Ring[], folds = 0, n = 32) {
    const satin = tint(color, 0.12);
    const woven = loft(rings, color, n, ([x, y, z], t, i) => {
      const r = rings[i],
        f = 1 + folds * (1 + cos(8 * t)) * (1 - i / (rings.length - 1));
      return [
        (x - (r[3] || 0)) * f + (r[3] || 0),
        y,
        (z - (r[4] || 0)) * f + (r[4] || 0),
      ];
    });
    for (let j = 0; j < woven.length; j++) {
      const strip = Math.floor(j / 2) % n;
      if (variant === 12 && (strip + Math.floor(j / (2 * n))) % 4 === 0)
        woven[j][3] = j % 2 ? edge : face;
      if (
        (variant % 4 === 2 && strip % 4 === 0) ||
        (variant % 4 === 1 && strip % 8 === 1)
      )
        woven[j][3] = variant % 4 === 2 ? face : satin;
    }
    add(woven);
    if (variant % 4 === 3) {
      const middle = Math.floor(rings.length / 2);
      const rows =
        slot === "abaya" && rings.length === 8 ? [1, 2, 3, 4, 5] : [middle];
      for (const row of rows) {
        const [y, rx, rz, x = 0, z = 0] = rings[row];
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4;
          const bead =
            rows.length > 1
              ? 1.05
              : slot === "bag"
                ? 0.92
                : slot === "shoes"
                  ? 0.77
                  : 0.55;
          const f = 1 + folds * 2 * (1 - row / (rings.length - 1));
          gem(
            [x + rx * f * sin(a), y, z + rz * f * cos(a)],
            [bead, bead, bead],
            variant === 3 ? "#935639" : edge,
          );
        }
      }
    }
  }
  function piping(path: Point[], width = 0.85, metal = edge) {
    add(tube(path, width, metal, 6));
  }
  function band(
    y: number,
    w: number,
    d: number,
    h: number,
    x = 0,
    z = 0,
    c = edge,
  ) {
    add(
      loft(
        [
          [y, w, d, x, z],
          [y + h, w, d, x, z],
        ],
        c,
        24,
      ),
    );
  }
  if (slot === "abaya" || slot === "top" || slot === "dress") {
    const loose = slot === "abaya",
      top = slot === "top";
    const count = loose ? 8 : 6,
      shape = cut % count,
      detail = Math.floor(cut / count);
    // Each base block has its own hem, knee, pleat depth and sleeve profile.
    const [hem, width, knee, folds] = top
      ? [
          [83, 25, 0, 0.075],
          [78, 24, 0, 0.02],
          [86, 23, 0, 0],
          [89, 22, 0, 0.04],
          [79, 28, 0, 0.03],
          [81, 25, 0, 0.045],
        ][shape]
      : loose
        ? [
            [9, 28, 25, 0.025],
            [10, 36, 29, 0.065],
            [6, 33, 27, 0],
            [12, 39, 30, 0.04],
            [9, 32, 23, 0.02],
            [10, 38, 26, 0.01],
            [8, 25, 24, 0.01],
            [7, 35, 28, 0.045],
          ][shape]
        : [
            [13, 33, 25, 0.025],
            [18, 43, 30, 0.065],
            [24, 38, 29, 0.04],
            [9, 42, 32, 0.01],
            [12, 32, 21, 0.02],
            [15, 39, 27, 0.05],
          ][shape];
    const depth = top ? 16 : width * 0.68,
      waist = loose ? [21, 20, 22, 23, 19, 21, 20, 22][shape] : top ? 17 : 15;
    const panel: Ring[] = [
      [hem, width, depth],
      [hem + 2, width - 0.5, depth - 0.3],
    ];
    if (!top) panel.push([50, knee, 18], [85, 22, 14]);
    panel.push([101, waist, 13], [122, 20, 14], [134, 22, 11], [138, 9, 8]);
    cloth(panel, folds);
    add(
      loft(
        [
          [hem, width + 0.35, depth + 0.35],
          [hem + 1, width + 0.25, depth + 0.35],
        ],
        edge,
        32,
        ([x, y, z], t) => {
          const f = 1 + folds * (1 + cos(8 * t));
          return [x * f, y, z * f];
        },
      ),
    );
    if (!loose || detail === 4) {
      const r = waist * (1 + folds) + 1.4;
      band(99, r, 14.7, 5);
      if (detail === 4) {
        gem([0, 101, 15], [3.5, 2.4, 1], color);
        cloth(
          [
            [67, 3, 1, 7, 21],
            [101, 2, 1, 1, 15],
          ],
          0,
          10,
        );
      }
    }
    if (shape === 2 || shape === 5 || shape === 7) {
      const y = top ? hem + 6 : shape === 2 ? 47 : 66;
      cloth(
        [
          [y, top ? 26 : knee + 5, top ? 18 : 22],
          [y + 5, top ? 23 : knee + 2, top ? 17 : 21],
          [98, waist + 2, 14],
        ],
        shape === 5 ? 0.08 : 0.025,
      );
    }
    if (hasOuterLayer(id))
      cloth(
        [
          [detail === 5 ? 116 : 126, 30, 17],
          [133, 27, 13],
          [139, 10, 9],
        ],
        0.055,
      );
    for (const s of sides) {
      const sleeve = (shape + detail) % 6;
      const end = top
        ? [107, 82, 92, 113, 99, 87][sleeve]
        : [78, 80, 84, 79, 81, 83][sleeve];
      const hand = (24 + (102 - end) * 0.14) * s;
      const [cuff, puff, elbow, cap] = [
        [9, 9, 7, 7],
        [6, 10, 7, 7],
        [5, 5, 6, 9],
        [12, 11, 9, 7],
        [6, 7, 10, 9],
        [8, 6, 7, 10],
      ][sleeve];
      cloth(
        [
          [end, cuff, cuff, hand],
          [end + 4, cuff, cuff, hand],
          [end + 8, puff, puff, hand - s],
          [Math.max(end + 9, 110), elbow, elbow, 23 * s],
          [131, cap, cap, 20 * s],
          [135, 5, 6, 19 * s],
          [137, 0, 0, 16 * s],
        ],
        0.02,
        16,
      );
      band(end, cuff + 0.45, cuff + 0.45, sleeve === 1 ? 4 : 1.6, hand);
      if (loose || shape === 2) {
        const seam = detail === 3 ? 8 : 3;
        const path: Point[] = [
          [s * 6, 138, 7],
          [s * (shape === 1 ? 8 : 4), 122, 14.4],
          [s * seam, 101, 13.4],
        ];
        if (!top) path.push([s * seam, 85, 14.6], [s * seam, 50, 18.6]);
        path.push([s * seam, hem, depth * (1 + folds)]);
        piping(path, shape === 1 ? 1.3 : 0.7);
      }
      if (detail === 2)
        cloth(
          [
            [121, 0, 0, 8 * s, 14],
            [132, 5, 2, 9 * s, 12],
            [138, 3, 1.5, 6 * s, 7],
          ],
          0,
          10,
        );
    }
    if (detail === 1 || shape === 1) {
      add(
        loft(
          [
            [137, 12, 10],
            [141, 7, 7],
          ],
          face,
        ),
      );
      for (let i = 0; i < 5; i++)
        gem([0, 126 - 5 * i, 14.6 - i * 0.12], [0.85, 0.85, 0.85]);
    } else if (shape === 4 || shape === 6) {
      band(137, 9.5, 8, 4, 0, 0, face);
    } else {
      for (const s of sides)
        piping(
          [
            [s * 6, 138, 6],
            [s * 6, 133, 10],
            [0, 126, 14],
          ],
          0.7,
        );
      gem([0, 126, 14], [1.6, 2, 1]);
    }
    if (detail === 3)
      cloth(
        [
          [53, 6, 1, 14, 20],
          [98, 5, 1, 12, 13],
          [135, 4, 2, 15, 10],
        ],
        0.04,
        12,
      );
  } else if (slot === "bottom") {
    const shape = cut % 6,
      detail = Math.floor(cut / 6);
    const high = detail === 2 ? 110 : 103;
    if (shape < 3) {
      const [y, w, d, fold] = [
        [16, 32, 23, 0.085],
        [11, 39, 25, 0.02],
        [21, 30, 21, 0.045],
      ][shape];
      cloth(
        [
          [y, w, d],
          [35, 30, 21],
          [87, 21, 14],
          [high, 14, 11],
        ],
        fold,
      );
      if (shape === 2)
        for (const h of [40, 60])
          cloth(
            [
              [h, 32 - (h - 40) / 5, 23],
              [h + 20, 26 - (h - 40) / 5, 18],
              [86, 22, 15],
            ],
            0.055,
          );
      if (detail === 1)
        for (const h of [0, 4])
          add(
            loft(
              [
                [y + h, w + 0.6, d + 0.6],
                [y + h + 1.6, w + 0.6, d + 0.6],
              ],
              edge,
              32,
              ([x, b, z], t) => {
                const f = 1 + fold * (1 + cos(8 * t));
                return [x * f, b, z * f];
              },
            ),
          );
    } else {
      cloth([
        [77, 20, 13],
        [86, 20, 13],
        [high, 14, 11],
      ]);
      for (const s of sides) {
        const [w, k] = [
          [10, 10],
          [7, 7],
          [11, 7],
        ][shape - 3];
        const x = 10 * s;
        cloth(
          [
            [9, w, w, x],
            [34, k, k + 1, x],
            [48, k, k + 1, x],
            [79, 10, 11, 9 * s],
            [86, 9, 10, 9 * s],
          ],
          0.012,
          20,
        );
        if (detail === 1) {
          band(9, w + 0.35, w + 0.35, 2, x);
          band(13, w + 0.2, w + 0.2, 1, x);
        }
      }
    }
    band(high - 5, 16.9, 12.7, 6);
  } else if (slot === "shoes") {
    const shape = cut % 8,
      detail = Math.floor(cut / 8);
    const [sole, h, toe] = [
      [2, 9, 12.5],
      [1, 8, 14],
      [3, 12, 12.5],
      [4, 10, 13],
      [2, 38, 13],
      [3, 27, 13],
      [1, 10, 15],
      [2, 17, 13],
    ][shape];
    for (const s of sides) {
      const x = s * 10;
      add(
        loft(
          [
            [0, 0, 0, x, 4],
            [0.2, 5.6, toe, x, 4],
            [sole, 5.6, toe, x, 4],
          ],
          "#473540",
          16,
        ),
      );
      const shoe: Ring[] = [
        [sole, 5.5, toe, x, 4],
        [6, 5.1, toe - 0.3, x, 4],
        [8, 4.7, 7, x, 1],
      ];
      if (h > 8) shoe.push([h, h > 20 ? 7 : 4.7, h > 20 ? 8 : 5, x]);
      cloth(shoe, 0, 16);
      if (shape === 0)
        for (const d of sides) gem([x + d * 1.6, 7.3, 11], [2, 1.3, 1.2], face);
      if (shape === 7 || shape === 2)
        for (let i = 0; i < 3; i++)
          piping(
            [
              [x - 3, 7 + i * 2, 8 - i],
              [x + 3, 7 + i * 2, 8 - i],
            ],
            0.5,
          );
      if (shape === 5) band(h - 5, 8, 9, 6, x, 0, face);
      if (detail === 1)
        piping(
          [
            [x - 5, 4, 9],
            [x, 9, 8],
            [x + 5, 4, 9],
          ],
          1.35,
        );
      if (detail === 2) {
        band(8, 5.5, 7.8, 3, x, 1);
        gem([x, 10, 9], [2.5, 2, 1], face);
      }
      if (detail === 3) band(h - 1, h > 20 ? 7.4 : 5.2, h > 20 ? 8.3 : 6, 3, x);
      gem([x, 7.2, 11], [shape === 1 ? 2 : 1, 1.3, 1.4]);
    }
  } else if (slot === "bag") {
    const shape = cut % 8,
      detail = Math.floor(cut / 8);
    const [height, base, belly, rim, d, n] = [
      [17, 8, 13, 11, 6, 24],
      [13, 13, 13, 13, 4, 8],
      [21, 4, 11, 5, 5, 24],
      [17, 9, 12, 14, 7, 16],
      [19, 12, 12, 12, 7, 8],
      [16, 8, 14, 8, 7, 24],
      [21, 9, 10, 11, 8, 20],
      [15, 5, 12, 14, 6, 12],
    ][shape];
    const x = 44,
      z = 9,
      y = 62 - height;
    cloth(
      [
        [y, 0, 0, x, z],
        [y + 0.2, base, d - 0.6, x, z],
        [y + height * 0.48, belly, d, x, z],
        [62, rim, d - 0.5, x, z],
        [62.2, 0, 0, x, z],
      ],
      shape === 7 ? 0.07 : 0,
      n,
    );
    piping(
      [
        [x - rim * 0.75, 61, z],
        [33, 68, 6],
        [27, 74, 0],
        [32, 75, 1],
        [49, 70, 6],
        [x + rim * 0.75, 61, z],
      ],
      1.35,
    );
    if (detail === 1 || shape === 1)
      cloth(
        [
          [53, 0, 0, x, z + d + 1],
          [58, rim, 1, x, z + d],
          [62, rim, 1, x, z + d - 0.2],
        ],
        0,
        12,
      );
    if (detail === 2)
      for (const s of sides)
        cloth(
          [
            [y + 2, 4, 2, x + s * 5, z + d],
            [y + 9, 4, 2, x + s * 5, z + d],
          ],
          0,
          10,
        );
    if (detail === 3) {
      piping([
        [x, 59, z + d],
        [x + 6, 53, z + d + 1],
        [x + 7, 49, z + d + 2],
      ]);
      add(
        loft(
          [
            [40, 3, 3, x + 7, z + d + 2],
            [49, 1, 1, x + 7, z + d + 2],
          ],
          edge,
          12,
        ),
      );
    }
    gem([x, detail === 1 ? 54 : 59, z + d + 1], [2, 1.8, 1.5]);
  } else if (slot === "scarf") {
    const shape = cut % 7,
      detail = Math.floor(cut / 7);
    const [height, width, length, offset, tip] = [
      [129, 26, 66, -15, 6],
      [135, 21, 89, 13, 4],
      [119, 29, 77, -19, 8],
      [126, 24, 51, 14, 4],
      [134, 17, 99, -12, 7],
      [124, 31, 74, 22, 3],
      [131, 28, 57, -19, 5],
    ][shape];
    // Keep the drape outside even the puff sleeve and cape blocks.
    function drape(hem: number, surplus: number) {
      const profile: Ring[] = [
        [119, 37, 20],
        [131, 35, 19],
        [135, 30, 17],
        [137, 24, 16],
        [140, 12, 11],
        [142, 8, 8],
      ];
      if (hem < 119) profile.unshift([hem, 38, 21]);
      const rows = profile.filter(([y]) => y >= hem);
      if (rows[0][0] > hem) {
        const prev = profile[profile.indexOf(rows[0]) - 1],
          next = rows[0];
        const t = (hem - prev[0]) / (next[0] - prev[0]);
        rows.unshift([
          hem,
          prev[1] + (next[1] - prev[1]) * t,
          prev[2] + (next[2] - prev[2]) * t,
        ]);
      }
      return rows.map(([y, w, d]): Ring => [
        y,
        w + (width - 17) * 0.085 + surplus,
        d + surplus,
      ]);
    }
    cloth(drape(height, 0), shape === 2 ? 0.045 : 0.015);
    const tails = detail === 1 ? [offset, -offset] : [offset];
    for (const x of tails) {
      const y = x === offset ? length : length + 10;
      const z = y < 70 ? 24 : 19;
      cloth(
        [
          [y, tip, 1.5, x, z],
          [y + 7, tip + 0.4, 1.7, x, z],
          [117, 4, 2, Math.sign(x) * 13, 17],
          [136, 6, 3, Math.sign(x) * 11, 12],
        ],
        0.055,
        16,
      );
      band(y, tip + 0.9, 2, 1.7, x, z);
      if (detail === 3)
        for (let k = -2; k <= 2; k++)
          piping(
            [
              [x + k * tip * 0.4, y, z],
              [x + k * tip * 0.52, y - 8 + (k % 2), z],
            ],
            0.55,
          );
    }
    if (detail === 2) cloth(drape(height - 7, 1.4).slice(0, 3), 0.035);
  } else {
    const shape = cut % 6,
      detail = Math.floor(cut / 6);
    const y = [115, 117, 111, 118, 121, 113][detail];
    const collar = outerLayer ? 17 : 9;
    const chest = outerLayer ? 23 : 14;
    const pendant = outerLayer ? 22 : 16;
    function chain(h: number, w: number, r: number, c: string) {
      piping(
        [
          [-6, 143, 0],
          [0, 143, -8],
          [6, 143, 0],
          [w, 138, collar],
          [w * 0.73, 130, chest],
          [0, h, pendant],
          [-w * 0.73, 130, chest],
          [-w, 138, collar],
          [-6, 143, 0],
        ],
        r,
        c,
      );
    }
    chain(y, 10, detail === 4 ? 2 : 1, edge);
    if (detail === 2) chain(y + 8, 12, 0.8, face);
    if (detail === 5) chain(y + 1, 8, 1.2, color);
    if (detail === 1)
      for (const s of sides)
        for (let i = 1; i <= 4; i++)
          gem(
            [
              s * i * 1.46,
              y + ((130 - y) * i) / 5,
              pendant + ((chest - pendant) * i) / 5,
            ],
            [1.45, 1.45, 1.45],
            i % 2 ? color : pearl,
          );
    if (detail === 3)
      for (const s of sides) gem([s * 6, 125, chest], [2, 3, 2], color);
    const cy = y - 5;
    if (shape === 0 || shape === 3)
      add(
        loft(
          [
            [y - 10, 0, 0, 0, pendant],
            [cy - (shape === 0 ? 2 : 0), 4, 2, 0, pendant],
            [y, 0, 0, 0, pendant],
          ],
          color,
          shape === 0 ? 10 : 4,
        ),
      );
    if (shape === 1 || shape === 4) {
      const count = shape === 1 ? 6 : 3;
      for (let i = 0; i < count; i++) {
        const a = (2 * PI * i) / count;
        gem([3 * sin(a), cy + 3 * cos(a), pendant], [2.5, 2.5, 2], color);
      }
      gem([0, cy, pendant + 2], [2, 2, 2]);
    }
    if (shape === 2 || shape === 5) {
      const path: Point[] = [];
      for (let i = 0; i <= 20; i++) {
        const a = (2 * PI * i) / 20,
          r = shape === 5 && i % 2 ? 2.7 : 5;
        path.push([r * sin(a), cy + r * cos(a), pendant]);
      }
      piping(path, 1.2, color);
      gem([0, cy, pendant], [1.5, 1.5, 1.5]);
    }
    gem([0, y, pendant], [1.4, 1.4, 1.4]);
    if (variant % 4 === 3 || variant === 12)
      for (const s of sides)
        gem(
          [s * 3, y + (130 - y) * 0.41, pendant],
          [1.3, 1.3, 1.3],
          variant === 12 ? gold : pearl,
        );
  }
  return mesh;
}
