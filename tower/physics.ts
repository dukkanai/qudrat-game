// World coordinates increase to the right. All blocks share a depth and
// depthwise centre, so each horizontal contact reduces to an interval on x.
export const BLOCK_WIDTH = 100;
export const BASE_WIDTH = 120;
export const WARNING_MARGIN = 15;

export type Block = Readonly<{ x: number; mass: number }>;

export type Balance = {
  status: "stable" | "warning" | "falling";
  joint: number; // Index of the first moving block, zero on the fixed base.
  direction: -1 | 0 | 1;
  pivotX: number;
  centerX: number; // Projected centre of mass of the stack above this contact.
  margin: number; // Signed distance to the nearer contact edge.
  left: number;
  right: number;
};

/** Bottom to top, excluding the fixed base. Preview and release use the same test. */
export function analyze(blocks: readonly Block[]): Balance {
  for (const { x, mass } of blocks) {
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(mass) || mass <= 0)
      throw new RangeError("موضع القطعة أو كتلتها غير صالح.");
  }

  let critical: Balance = {
    status: "stable",
    joint: 0,
    direction: 0,
    pivotX: 0,
    centerX: 0,
    margin: BASE_WIDTH / 2,
    left: -BASE_WIDTH / 2,
    right: BASE_WIDTH / 2,
  };
  let mass = 0;
  let moment = 0;
  for (let joint = blocks.length - 1; joint >= 0; joint--) {
    const block = blocks[joint];
    mass += block.mass;
    moment += block.x * block.mass;
    const supportX = joint === 0 ? 0 : blocks[joint - 1].x;
    const radius = (joint === 0 ? BASE_WIDTH : BLOCK_WIDTH) / 2;
    const left = Math.max(supportX - radius, block.x - BLOCK_WIDTH / 2);
    const right = Math.min(supportX + radius, block.x + BLOCK_WIDTH / 2);

    // Keep moments integral through the edge test. Exactly on an edge there
    // is no restoring moment, so the game treats that placement as a fall.
    const toLeft = moment - left * mass;
    const toRight = right * mass - moment;
    const margin = Math.min(toLeft, toRight) / mass;
    // Ties favour the higher joint.
    if (margin < critical.margin) {
      const direction = toLeft < toRight ? -1 : toRight < toLeft ? 1 : 0;
      const centerX = moment / mass;
      critical = {
        status:
          margin <= 0
            ? "falling"
            : margin <= WARNING_MARGIN
              ? "warning"
              : "stable",
        joint,
        direction,
        pivotX: direction < 0 ? left : direction > 0 ? right : centerX,
        centerX,
        margin,
        left,
        right,
      };
    }
    // A disconnected stack cannot transmit its load to a lower contact.
    if (left >= right) break;
  }
  return critical;
}
