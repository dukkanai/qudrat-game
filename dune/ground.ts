// One differentiable ridge and flat staging/run-out zones. Surface is
// independent of geometry, so A/B runs always traverse the same profile.
export const crest = 51,
  finish = 103;
const start = 7,
  length = crest - start;
// A rounded wind lip on the crest, same for all surfaces.
const lip = (x: number) => 0.63 * Math.exp(-((x - crest) ** 2) / 18);
export function height(x: number) {
  const u = (x - start) / length;
  return u <= 0 || u >= 2 ? 0 : 5 * (1 - Math.cos(Math.PI * u)) + lip(x);
}
export function slope(x: number) {
  const u = (x - start) / length;
  return u <= 0 || u >= 2
    ? 0
    : ((5 * Math.PI) / length) * Math.sin(Math.PI * u) -
        ((x - crest) * lip(x)) / 9;
}
