// Display space 320 × 220, y down, anchor at the reel. Zero metres is the
// launch position, with room for a brief dip above ground. The engine supplies
// BOTH heights. This illustration never measures forces or decides a move.
const reel = { x: 38, y: 178 };
export const kiteY = (metres: number) => 163 - 7.5 * metres;

function ease(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// Smooth onset and decay, zero velocity at the peak and both ends.
function pulse(t: number, peak: number) {
  return t < peak ? ease(t / peak) : ease((1 - t) / (1 - peak));
}

export function kiteFrame(
  from: number,
  to: number,
  action: "release" | "tighten",
  wind: "up" | "down",
  t: number,
) {
  const pulling = action === "tighten";
  const correcting = pulling && wind === "down";
  // A downdraft pushes the kite down first. Pitch changes before recovery
  // in the prevailing horizontal wind. The gain is a game abstraction.
  const dip = correcting ? 6 * pulse(t / 0.62, 0.38) : 0;
  const lift = correcting ? ease((t - 0.24) / 0.76) : ease(t);
  const y = kiteY(from) + (kiteY(to) - kiteY(from)) * lift + dip;
  const pitch = pulse(t, 0.36);
  const angle = correcting
    ? 9 * pulse(t / 0.32, 0.44) - 14 * pulse((t - 0.12) / 0.88, 0.37)
    : (wind === "down" ? 13 : -9) * pitch;

  // Trailing lateral drift follows pitch. The reel pays out (or draws in)
  // briefly then settles on the same arc, even across a reload. The
  // largest possible rise above the reel is 150 units, below the minimum
  // chord of 167, so the tip stays downwind throughout the legal range.
  const strain = pulse(t, 0.48);
  const chord = 175 + (pulling ? -8 : 13) * pulse(t, 0.56);
  const span = Math.sqrt(chord ** 2 - (reel.y - y) ** 2);
  const kite = { x: reel.x + span, y };

  // Parabolic gravity sag decreases as tension rises and as the horizontal
  // span shortens. Pin both ends explicitly to avoid accumulated drift.
  const sag = (8 + (pulling ? -7 : 6) * strain) * (span / 175) ** 2;
  const line = [reel];
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    line.push({
      x: reel.x + u * span,
      y: reel.y + u * (kite.y - reel.y) + 4 * u * (1 - u) * sag,
    });
  }
  line.push(kite);
  return { kite, line, angle: t <= 0 || t >= 1 ? 0 : angle };
}
