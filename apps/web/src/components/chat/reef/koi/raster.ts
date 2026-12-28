// Adapted from Koi Fetch (4a6f4cb), render.py. The two tail lobes move independently.
import { koiProfiles, reefConfig } from "../config";
import type { Pose } from "../simulation/drift";
import { bodyColumn, finShape, flankWidth, tailBlend } from "../simulation/body";
import { clamp } from "../simulation/math";
import type { ReefPalette } from "../palette";
import type { ReefPreferences } from "../preferences";
import { CastShadow, rim, scaleFinish, scaleLight, scaleRoll } from "./lighting";
import { blendSteps, marking, pigments } from "./markings";
import { sprite } from "./sprite";
const { sin, cos, abs, min, max } = Math;
// Match Python's nearest-even rounding at half pixels.
function round(v: number) {
  const lower = Math.floor(v);
  const midpoint = lower + 0.5;
  return lower + (v === midpoint ? lower & 1 : Number(v > midpoint));
}
const dither = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const visible = (x: number, y: number, value: number) =>
  value > 14 + dither[(y & 3) * 4 + (x & 3)]! * 6;
const skins = Array.from({ length: reefConfig.koi.count }, (_, id) => {
  const profile = id % koiProfiles.length;
  const { fins } = koiProfiles[profile]!;
  return Array.from({ length: 128 }, (_, col) => {
    const flank = flankWidth(col);
    const tail = tailBlend(col);
    const samples = [];
    for (let j = 0; j < 64; j++) {
      const value = sprite[j * 128 + col]!;
      if (value <= 25) continue;
      const v = (j / 63 - 0.5) / 2;
      const mark = marking(profile, col, v * 126);
      const { offset, sweep } = finShape(fins, col, v);
      const across = clamp(v / flank, -1, 1);
      const crown = (1 - across * across) * (1 - tail);
      const reach = abs(offset) - flank;
      const side = offset > 0 ? 1 : -1;
      const stroke = side * 0.32 - 25 * reach;
      samples.push({
        across,
        crown,
        side,
        reach,
        sinOffset: sin(stroke),
        cosOffset: cos(stroke),
        value,
        pigment: mark === null ? -1 : pigments.indexOf(mark),
        offset,
        sweep,
        finish: scaleFinish(id, col, v, crown),
      });
    }
    return samples;
  });
});

export class KoiRaster {
  private readonly weights: Uint32Array;
  private readonly paint: Uint8Array;
  private paintBuckets?: number[][][];
  private shadow?: CastShadow;
  private readonly spark: Float32Array;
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
    this.weights = new Uint32Array(n * pigments.length);
    this.paint = new Uint8Array(n);
    this.spark = new Float32Array(n);
    this.total = new Float32Array(n);
    this.lit = new Float32Array(n);
    this.peak = new Uint8Array(n);
    this.coverage = new Uint8Array(n);
    this.shade = new Uint8Array(n);

    this.occupied = new Uint8Array(n / 8);
  }
  draw(
    ctx: CanvasRenderingContext2D,
    pitch: number,
    palette: ReefPalette,
    f: Pose,
    lighting: ReefPreferences["lighting"],
    strength: number,
    time: number,
    field: Float32Array | undefined,
  ) {
    const inks = palette.coats[f.colour]!;
    const buckets = (this.paintBuckets ??= inks.map((row) => row.map<number[]>(() => [])));
    const columns = skins[f.id]!;
    const spark = this.spark;
    const depth = lighting === "depth",
      caustic = lighting === "caustics";
    const { length: L, phase, body } = f;
    const bank = clamp(f.turn * 0.45, -0.35, 0.35);
    const { total, lit, peak, w, h, weights, paint } = this;
    for (let col = 0; col < 128; col++) {
      const { cx, cy, tx, ty, nx, ny, sideFin, finPower, paddle, left, right } = bodyColumn(
        body,
        L,
        phase,
        col,
      );
      const roll = lighting === "glint" ? scaleRoll(phase, col, bank) : 0;
      const lightAcross = -0.6 * nx - 0.8 * ny;
      const sinPaddle = sin(paddle),
        cosPaddle = cos(paddle);
      for (const sample of columns[col]!) {
        const { across, crown, side, value } = sample;
        const facing = lightAcross * across;
        const light = 0.68 + 0.23 * facing + crown * (0.52 + 0.54 * facing);
        const reach = sample.reach * L;
        let offset = sample.offset * L;
        let sweep = sample.sweep * L;
        if (reach > 0) {
          // The paddle moves with the column. Each fin sample adds a fixed phase offset.
          const strokeSin = sinPaddle * sample.cosOffset + cosPaddle * sample.sinOffset;
          const strokeCos = cosPaddle * sample.cosOffset - sinPaddle * sample.sinOffset;
          sweep += reach * sideFin * 0.92 * finPower * strokeSin;
          const fan = sideFin * (0.28 * finPower * strokeCos + side * bank);
          offset += side * reach * (fan + (side > 0 ? right : left));
        }
        const x = round(cx + tx * sweep + nx * offset),
          y = round(cy + ty * sweep + ny * offset);
        if (x < 0 || x >= w || y < 0 || y >= h) continue;
        const j = y * w + x;
        if (!total[j]!) this.touched.push(j);
        if (lighting === "glint" && sample.finish)
          spark[j] = max(
            spark[j]!,
            scaleLight(f, col, sample.finish, across, crown, facing, time, roll) * (value / 255),
          );
        if (sample.pigment >= 0) {
          const slot = j * pigments.length + sample.pigment;
          weights[slot] = weights[slot]! + value;
        }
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
      // Several skin samples land on one square. Blend the dominant mark with the base tint.
      let best = 0,
        pigment = 0;
      for (let k = 0; k < pigments.length; k++) {
        const slot = j * pigments.length + k;
        if (weights[slot]! > best) {
          best = weights[slot]!;
          pigment = k;
        }
        weights[slot] = 0;
      }
      const weight = Math.fround(best / total[j]!);
      const blend = min(blendSteps, Math.round((weight - 0.1) * 6.4));
      paint[j] = blend > 0 ? pigment * blendSteps + blend : 0;
      coverage[j] = value;
      shade[j] = min(255, round((value * lit[j]!) / total[j]!));
      const cell = (Math.floor(j / w) >> 2) * (w >> 1) + ((j % w) >> 1);
      if (!occupied[cell]) {
        occupied[cell] = 1;
        cells.push(cell);
      }
      peak[j] = total[j] = lit[j] = 0;
    }
    if (depth) {
      this.shadow ??= new CastShadow();
      this.shadow.draw(
        ctx,
        this.touched,
        coverage,
        w,
        pitch,
        f,
        time,
        strength * palette.shadowOpacity,
      );
      for (const k of this.touched) spark[k] = rim(k, w, coverage) * 0.75;
    } else if (field) {
      const offset = f.id < 2 ? 2 * w + 2 : w + 1;
      for (const k of this.touched)
        spark[k] = (field[k + offset] ?? 0) * (0.43 + (0.48 * coverage[k]!) / 255);
    }
    const baseAlpha = f.alpha * (1 - (depth ? 0.11 : caustic ? 0.075 : 0) * strength);
    const glintAlpha = f.alpha * (f.id < 2 ? 1 : 0.71);
    const size = pitch * reefConfig.koi.dotSize;
    ctx.globalAlpha = baseAlpha;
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
        if (visible(px, py, coverage[k]!)) {
          mask |= 1 << i;

          sum += shade[k]!;
          count++;
        }
      }
      this.occupied[cell] = 0;
      if (!mask) continue;
      const level = min(6, Math.floor((Math.floor(sum / count) * 7) / 256));
      const byPaint = buckets[level]!;
      for (let i = 0; i < 8; i++)
        if (mask & (1 << i)) {
          const j = (y + (i >> 1)) * w + x + (i & 1);
          byPaint[paint[j]!]!.push(j);
        }
    }
    // Dots within one koi don't overlap. Flush before the next koi to preserve depth.
    for (let level = 0; level < buckets.length; level++) {
      const row = buckets[level]!;
      for (let tint = 0; tint < row.length; tint++) {
        const dots = row[tint]!;
        if (!dots.length) continue;
        ctx.fillStyle = inks[level]![tint]!;
        for (const j of dots) {
          ctx.fillRect(
            ((j % w) + 0.5) * pitch - size * 0.5,
            (Math.floor(j / w) + 0.5) * pitch - size * 0.5,
            size,
            size,
          );
        }
        dots.length = 0;
      }
    }
    if (lighting !== "off") {
      ctx.fillStyle = palette.reflection;
      for (const k of this.touched) {
        const value = spark[k]!;
        spark[k] = 0;
        if (value < 0.025 || !visible(k % w, Math.floor(k / w), coverage[k]!)) continue;
        ctx.globalAlpha = min(1, value * strength) * glintAlpha;
        ctx.fillRect(
          ((k % w) + 0.5) * pitch - size * 0.5,
          (Math.floor(k / w) + 0.5) * pitch - size * 0.5,
          size,
          size,
        );
      }
    }
    for (const k of this.touched) coverage[k] = 0;
    this.touched.length = 0;
    cells.length = 0;
  }
}
