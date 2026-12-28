// The raster and the wake sample the same deformed Koi Fetch sprite.
import type { koiProfiles } from "../config";
import { clamp, TAU } from "./math";
const { sin, hypot, min, max } = Math;
export const KOI_NODES = 20;
const tailPhase = (beat: number, s: number) => beat - 6.5 * s - 7 * max(0, s - 0.56);
export function power(beat: number, strokes: number, glide: number) {
  const cycle = strokes + glide;
  const p = (((beat / TAU) % cycle) + cycle) % cycle;
  const x = clamp(min(p, strokes - p) / 0.35, 0, 1);
  return x * x * (3 - 2 * x);
}

export function bendBody(
  nodes: readonly [number, number][],
  f: { length: number; speed: number; phase: number; strokes: number; glide: number },
) {
  const { length: L, phase, strokes, glide } = f;
  const swim = clamp(f.speed / L, 0.25, 0.8);
  const thrust: number[] = [];
  const spine = nodes.map(([x, y], k) => {
    const u = k / (KOI_NODES - 1);
    const a = nodes[max(0, k - 1)]!,
      b = nodes[min(KOI_NODES - 1, k + 1)]!;
    const tx = a[0] - b[0],
      ty = a[1] - b[1],
      norm = hypot(tx, ty) || 1;
    const amp = L * (0.002 + (0.095 + 0.085 * swim) * u * u);
    thrust.push(power(phase - 3.5 * u, strokes, glide));
    const offset = (amp * (0.12 + 0.88 * thrust[k]!) * sin(tailPhase(phase, u))) / norm;
    return [x - ty * offset, y + tx * offset] as const;
  });
  const fork = spine[Math.round(0.56 * (KOI_NODES - 1))]!,
    tip = spine[KOI_NODES - 1]!;
  const dx = tip[0] - fork[0],
    dy = tip[1] - fork[1],
    tailL = hypot(dx, dy) || 1;

  return { spine, thrust, dx, dy, tailL };
}

export const flankWidth = (col: number) => 0.067 - 0.047 * (col / 127);

export const tailBlend = (col: number) => clamp((col / 127 - 0.56) / 0.17, 0, 1);

// In body lengths so the raster can cache the shape and the wake can sample the same tips.
export function finShape(fins: (typeof koiProfiles)[number]["fins"], col: number, v: number) {
  const reach = max(0, Math.abs(v) - flankWidth(col));
  const side = Math.sign(v);
  const t = clamp((col - 66) / 20, 0, 1);
  const width = fins.wing + t * (fins.tail - fins.wing + side * fins.split);
  return {
    offset: v + side * reach * (width - 1),
    sweep: (1 - t) * fins.sweep * reach,
  };
}

export function bodyColumn(
  body: ReturnType<typeof bendBody>,
  L: number,
  phase: number,
  col: number,
) {
  const { spine, thrust, dx, dy, tailL } = body;
  const u = col / 127,
    pos = u * (KOI_NODES - 1),
    k = min(KOI_NODES - 2, Math.floor(pos)),
    t = pos - k;
  const a = spine[k]!,
    b = spine[k + 1]!;
  const vx = b[0] - a[0],
    vy = b[1] - a[1],
    norm = hypot(vx, vy) || 1;
  const cx = a[0] + t * vx,
    cy = a[1] + t * vy,
    tx = vx / norm,
    ty = vy / norm;
  const tail = tailBlend(col);
  const nx = -((1 - tail) * ty + (tail * dy) / tailL),
    ny = (1 - tail) * tx + (tail * dx) / tailL;

  const flank = L * flankWidth(col),
    sideFin = clamp((0.73 - u) / 0.13, 0, 1);
  const drive = thrust[k]! + (thrust[k + 1]! - thrust[k]!) * t;
  const finPower = 0.28 + 0.72 * drive;
  const paddle = phase - u * 8,
    curl = tailPhase(phase, u),
    fanWidth = (1 - sideFin) * 0.34 * finPower;
  const left = fanWidth * sin(curl - 0.7),
    right = fanWidth * sin(curl + 0.7);

  return { cx, cy, tx, ty, nx, ny, flank, sideFin, finPower, paddle, left, right, drive };
}
