export const pigments = ["pearl", "ink", "red", "gold"] as const;
type Pigment = (typeof pigments)[number];
export const blendSteps = 5;

// Sample in the original 128 × 64 sprite, before bending or spreading the fins.
export function marking(profile: number, x: number, y: number): Pigment | null {
  const r = Math.abs(y);
  if (x >= 69) {
    if (profile === 0) {
      if (x > 106 || r > 18) return "pearl";
      if (x > 93 && r < 11) return "gold";
    } else if (profile === 1) {
      if (x > 112) return "pearl";
      if (x > 96) return "ink";
      if (x > 79 && r < 6) return "gold";
    } else if (profile === 2) {
      if (x > 100) return "red";
      if (x > 85) return "pearl";
    } else {
      if (y > 0) return "pearl";
      if (x > 102) return "gold";
    }
    return null;
  }
  if (r >= 7.9) {
    if (profile === 0) return r > 15 ? "pearl" : r > 10 ? "gold" : null;
    if (profile === 1) return x < 24 ? "pearl" : "ink";
    if (profile === 2) return r > 16 ? "red" : "pearl";
    return y < 0 ? "pearl" : "gold";
  }

  const { sin, cos } = Math;
  const u =
    x +
    1.5 * sin(y * 0.57 + profile) +
    0.82 * sin(x * 0.7 + y * 0.89) +
    0.55 * cos(x * 0.53 - y * 0.26);
  const v = y + 0.96 * sin(x * 0.52 + y * 0.22) + 0.44 * cos(x * 0.86 + y * 0.57);
  const spot = (a: number, b: number, w: number, h: number, tilt = 0) =>
    ((u - a + (v - b) * tilt) / w) ** 2 + ((v - b) / h) ** 2 < 1;
  if (profile === 0) {
    return spot(12, -1.4, 9.5, 7.2, 0.32) ||
      spot(31, 3, 9, 8.1, -0.4) ||
      spot(37, -2, 6.8, 5) ||
      spot(55, -2.5, 8.3, 5, 0.58)
      ? "red"
      : "pearl";
  }
  if (profile === 1) {
    return spot(5, 4, 7, 7, -0.5) ||
      spot(19, -3, 9, 7, -0.65) ||
      spot(39, 3, 11, 6.8, 0.76) ||
      spot(59, -2, 9, 6, -0.7)
      ? "ink"
      : "gold";
  }
  if (profile === 2) {
    return spot(13, 3, 5.2, 5) ||
      spot(26, -3.1, 7.3, 6, 0.65) ||
      spot(43, 2, 8.3, 5.8, -0.7) ||
      spot(65, 0, 5, 4)
      ? "ink"
      : "pearl";
  }
  if (spot(8, -2, 7.2, 6.4) || spot(27, 4, 10.4, 5.5, -0.5) || spot(52, 1, 10, 6, 0.7))
    return "red";
  return spot(19, -5, 4.5, 6.4, 0.18) || spot(37, 0, 6.6, 5.5) || spot(57, -3, 5.8, 5)
    ? "ink"
    : "pearl";
}
