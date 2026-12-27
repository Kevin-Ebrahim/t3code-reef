// Adapted from Koi Fetch (4a6f4cb), render.py. The two tail lobes move independently.
import { reefConfig } from "../config";
import { KOI_NODES as N, power, type Pose } from "../simulation/drift";
import { clamp } from "../simulation/math";
import { sprite } from "./sprite";
const { sin, cos, hypot, abs, min, max } = Math;
// Match Python's nearest-even rounding at half pixels.
const round = (v: number) =>
  v - Math.floor(v) === 0.5 ? Math.floor((v + 0.5) / 2) * 2 : Math.round(v);
const tailPhase = (beat: number, s: number) => beat - 6.5 * s - 7 * max(0, s - 0.56);
const dither = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const columns = Array.from({ length: 128 }, (_, col) => {
  const samples: [number, number][] = [];
  for (let j = 0; j < 64; j++) {
    const value = sprite[j * 128 + col]!;
    if (value > 25) samples.push([(j / 63 - 0.5) / 2, value]);
  }
  return samples;
});

export class KoiRaster {
  total: Float32Array;
  peak: Uint8Array;
  lit: Float32Array;
  coverage: Uint8Array;
  shade: Uint8Array;

  touched: number[] = [];
  cells: number[] = [];
  occupied: Uint8Array;
  constructor(
    public w: number,
    public h: number,
  ) {
    const n = w * h;
    this.total = new Float32Array(n);
    this.lit = new Float32Array(n);
    this.peak = new Uint8Array(n);
    this.coverage = new Uint8Array(n);
    this.shade = new Uint8Array(n);

    this.occupied = new Uint8Array(n / 8);
  }
  draw(ctx: CanvasRenderingContext2D, pitch: number, inks: string[], f: Pose) {
    const { nodes, length: L, phase, strokes, glide } = f;
    const swim = clamp(f.speed / L, 0.25, 0.8);
    const thrust: number[] = [];
    const spine = nodes.map(([x, y], k) => {
      const u = k / (N - 1);
      const a = nodes[max(0, k - 1)]!,
        b = nodes[min(N - 1, k + 1)]!;
      const tx = a[0] - b[0],
        ty = a[1] - b[1],
        norm = hypot(tx, ty) || 1;
      const amp = L * (0.002 + (0.095 + 0.085 * swim) * u * u);
      thrust.push(power(phase - 3.5 * u, strokes, glide));
      const offset = (amp * (0.12 + 0.88 * thrust[k]!) * sin(tailPhase(phase, u))) / norm;
      return [x - ty * offset, y + tx * offset] as const;
    });
    const fork = spine[round(0.56 * (N - 1))]!,
      tip = spine[N - 1]!;
    const dx = tip[0] - fork[0],
      dy = tip[1] - fork[1],
      tailL = hypot(dx, dy) || 1;
    const bank = clamp(f.turn * 0.45, -0.35, 0.35);
    const { total, lit, peak, w, h } = this;
    for (let col = 0; col < 128; col++) {
      const u = col / 127,
        pos = u * (N - 1),
        k = min(N - 2, Math.floor(pos)),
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
      const tail = clamp((u - 0.56) / 0.17, 0, 1);
      const nx = -((1 - tail) * ty + (tail * dy) / tailL),
        ny = (1 - tail) * tx + (tail * dx) / tailL;
      const lightAcross = -0.6 * nx - 0.8 * ny;
      const flank = L * (0.067 - 0.047 * u),
        sideFin = clamp((0.73 - u) / 0.13, 0, 1);
      const finPower = 0.28 + 0.72 * (thrust[k]! + (thrust[k + 1]! - thrust[k]!) * t);
      const paddle = phase - u * 8,
        curl = tailPhase(phase, u),
        fanWidth = (1 - sideFin) * 0.34 * finPower;
      const left = fanWidth * sin(curl - 0.7),
        right = fanWidth * sin(curl + 0.7);
      for (const [v, value] of columns[col]!) {
        let offset = v * L;
        const across = clamp(offset / flank, -1, 1),
          crown = (1 - across * across) * (1 - tail),
          facing = lightAcross * across;
        const light = 0.68 + 0.23 * facing + crown * (0.52 + 0.54 * facing);
        const reach = abs(offset) - flank;
        let sweep = 0;
        if (reach > 0) {
          const side = offset > 0 ? 1 : -1,
            stroke = paddle + side * 0.32 - (25 * reach) / L;
          sweep = reach * sideFin * 0.92 * finPower * sin(stroke);
          const fan = sideFin * (0.28 * finPower * cos(stroke) + side * bank);
          offset += side * reach * (fan + (offset > 0 ? right : left));
        }
        const x = round(cx + tx * sweep + nx * offset),
          y = round(cy + ty * sweep + ny * offset);
        if (x < 0 || x >= w || y < 0 || y >= h) continue;
        const j = y * w + x;
        if (!total[j]!) this.touched.push(j);
        total[j] = total[j]! + value;
        lit[j] = lit[j]! + value * light;
        peak[j] = max(peak[j]!, value);
      }
    }
    // Accumulate each koi separately so translucent fish can pass behind one another.
    const area = (L * L) / (127 * 126);
    const { coverage, shade, cells, occupied } = this;
    for (const j of this.touched) {
      const value = round(0.3 * peak[j]! + 0.7 * min(peak[j]!, total[j]! * area));
      coverage[j] = value;
      shade[j] = min(255, round((value * lit[j]!) / total[j]!));
      const cell = (Math.floor(j / w) >> 2) * (w >> 1) + ((j % w) >> 1);
      if (!occupied[cell]) {
        occupied[cell] = 1;
        cells.push(cell);
      }
      peak[j] = total[j] = lit[j] = 0;
    }
    this.touched.length = 0;
    const size = pitch * reefConfig.koi.dotSize;
    ctx.globalAlpha = f.alpha;
    for (const cell of cells) {
      const x = (cell % (w >> 1)) * 2,
        y = Math.floor(cell / (w >> 1)) * 4;

      let mask = 0,
        sum = 0,
        count = 0;
      for (let i = 0; i < 8; i++) {
        const px = x + (i & 1),
          py = y + (i >> 1),
          k = py * w + px;
        if (coverage[k]! > 14 + dither[(py & 3) * 4 + (px & 3)]! * 6) {
          mask |= 1 << i;

          sum += shade[k]!;
          count++;
        }
        coverage[k] = 0;
      }
      this.occupied[cell] = 0;
      if (!mask) continue;
      const level = min(6, Math.floor((Math.floor(sum / count) * 7) / 256));
      ctx.fillStyle = inks[level]!;
      for (let i = 0; i < 8; i++)
        if (mask & (1 << i)) {
          ctx.fillRect(
            (x + (i & 1) + 0.5) * pitch - size * 0.5,
            (y + (i >> 1) + 0.5) * pitch - size * 0.5,
            size,
            size,
          );
        }
    }
    cells.length = 0;
  }
}
