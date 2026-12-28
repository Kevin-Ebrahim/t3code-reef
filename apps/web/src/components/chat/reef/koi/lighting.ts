import type { ReefPalette } from "../palette";
import type { Pose, DriftSchool } from "../simulation/drift";
// Resolve irregular patches in the fish's own scale coordinates.
const { sin, cos, floor, max, min } = Math;
export function scaleFinish(id: number, col: number, v: number, crown: number) {
  if (col < 8 || col > 77 || crown <= 0) return null;
  const row = floor(v * 40 + 0.5);
  const scale = floor(col / 3.6 + 0.5 * (row & 1));
  const seed = scale * 7.41 + row * 17.86 + id * 31.27;
  return {
    facet: sin(seed * 7.35),
    flickerPhase: seed * 3.1,
    polished: (0.5 + 0.5 * sin(seed * 3.87)) ** 2.6,
  };
}

export function scaleRoll(phase: number, col: number, bank: number) {
  return 0.33 * sin(phase * 0.57 - col * 0.068) + 0.76 * bank;
}

function seventhPower(x: number) {
  const square = x * x;
  return square * square * square * x;
}

export function scaleLight(
  f: Pose,
  col: number,
  finish: NonNullable<ReturnType<typeof scaleFinish>>,
  across: number,
  crown: number,
  facing: number,
  time: number,
  roll: number,
) {
  const { facet, flickerPhase, polished } = finish;
  const tilt = roll * across + 0.42 * facing;
  const beam = col * 0.097 - time * 2.45 - f.id * 1.86 + across * 0.85 - roll + facet * 0.98;
  const sweep = seventhPower(max(0, cos(beam)));
  const pulse = max(0, cos(flickerPhase + time * 2.38 + tilt));
  const flicker = seventhPower(pulse * pulse) * pulse;
  const face = max(0.07, 0.83 + tilt);
  return min(1, (sweep * 1.45 + flicker * 0.84) * polished * face * (0.68 + 0.43 * crown));
}

const SHADOW_SIZE = 76;

// Project the same silhouette onto the grid. The two closer swimmers sit further off the floor.
export class CastShadow {
  private readonly mask = document.createElement("canvas");
  private readonly pixels = new ImageData(SHADOW_SIZE, SHADOW_SIZE);
  private readonly soft = document.createElement("canvas");
  constructor() {
    this.mask.width = this.mask.height = this.soft.width = this.soft.height = SHADOW_SIZE;
  }
  draw(
    ctx: CanvasRenderingContext2D,
    indices: number[],
    coverage: Uint8Array,
    w: number,
    pitch: number,
    f: Pose,
    time: number,
    strength: number,
  ) {
    const { mask, pixels, soft } = this;
    const m = mask.getContext("2d"),
      s = soft.getContext("2d");
    if (!m || !s) return;
    const center = f.nodes[10]!,
      x0 = Math.round(center[0]) - SHADOW_SIZE / 2,
      y0 = Math.round(center[1]) - SHADOW_SIZE / 2;
    const { data } = pixels;
    data.fill(0);
    for (const j of indices) {
      const x = (j % w) - x0,
        y = Math.floor(j / w) - y0;
      if (x < 0 || x >= SHADOW_SIZE || y < 0 || y >= SHADOW_SIZE) continue;
      data[(y * SHADOW_SIZE + x) * 4 + 3] = (coverage[j]! * 255) / 135;
    }
    m.putImageData(pixels, 0, 0);
    s.clearRect(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    const near = f.id < 2;
    const height = (near ? 5.35 : 2.8) + 0.43 * sin(time * 0.53 + f.id);
    s.filter = near ? "blur(1.12px)" : "blur(.76px)";
    s.drawImage(mask, 0, 0);
    ctx.globalAlpha = min(0.96, strength * (near ? 0.91 : 0.58));
    ctx.drawImage(
      soft,
      (x0 + 0.64 * height) * pitch,
      (y0 + 0.83 * height) * pitch,
      SHADOW_SIZE * pitch,
      SHADOW_SIZE * pitch,
    );
    ctx.globalAlpha = 1;
  }
}
export function rim(k: number, w: number, coverage: Uint8Array) {
  const left = k % w ? coverage[k - 1]! : 0,
    above = coverage[k - w] ?? 0,
    diagonal = k % w ? (coverage[k - w - 1] ?? 0) : 0;
  const openings = 1 - Math.min(1, (left * 0.28 + above * 0.37 + diagonal * 0.35) / 143);
  const support = Math.min(
    1,
    ((k % w === w - 1 ? 0 : coverage[k + 1]! + (coverage[k + w + 1] ?? 0)) +
      (coverage[k + w] ?? 0)) /
      290,
  );
  return openings ** 1.5 * (0.36 + 0.64 * support);
}

// Interpolate a periodic table for the dense light field. Koi motion keeps full precision.
function createWaveSampler() {
  const samples = 1 << 14;
  const table = new Float32Array(samples + 1);
  for (let i = 0; i <= samples; i++) table[i] = sin((i * 2 * Math.PI) / samples);
  return (angle: number) => {
    const position = angle * (samples / (2 * Math.PI));
    const start = floor(position);
    const index = start & (samples - 1);
    const a = table[index]!;
    return a + (table[index + 1]! - a) * (position - start);
  };
}

// A low-frequency swell folds two sets of ripples into curved bands of light.
// Both the grid and the koi sample this same moving field at different depths.

export class Caustics {
  light = new Float32Array(0);
  private readonly waveSin = createWaveSampler();
  private readonly map = document.createElement("canvas");
  private readonly layer = document.createElement("canvas");
  private pixels?: ImageData;
  private columnOffsets = new Float64Array(0);

  draw(
    ctx: CanvasRenderingContext2D,
    school: DriftSchool,
    palette: ReefPalette,
    t: number,
    strength: number,
    dpr: number,
  ) {
    const { width: w, height: h, pitch: p } = school;
    const { map, layer, waveSin } = this;
    const waveCos = (angle: number) => waveSin(angle + Math.PI / 2);
    if (!this.pixels || map.width !== w || map.height !== h) {
      map.width = w;
      map.height = h;
      this.pixels = new ImageData(w, h);
      this.light = new Float32Array(w * h);
    }
    if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) {
      layer.width = ctx.canvas.width;
      layer.height = ctx.canvas.height;
    }
    const { data } = this.pixels;
    if (this.columnOffsets.length !== w) this.columnOffsets = new Float64Array(w);
    const { columnOffsets } = this;
    for (let i = 0; i < w; i++) columnOffsets[i] = 5.8 * waveCos(0.102 * i - 0.56 * t);
    const field = this.light;
    for (let j = 0; j < h; j++) {
      const a = waveSin(j * 0.095 + t * 0.64),
        b = waveCos(j * 0.132 - t * 0.63);
      const dy = (j / h - 0.5) * 2;
      for (let i = 0; i < w; i++) {
        const X = i + 5.2 * a + 3.7 * waveSin(0.098 * i - 0.091 * j + 0.52 * t);
        const Y = j + columnOffsets[i]! + 2.7 * b;
        const wave = waveSin(
          0.151 * X + 0.143 * Y - t * 0.95 + 0.85 * waveSin(Y * 0.147 - t * 0.72),
        );
        const cross = waveSin(
          0.105 * X - 0.178 * Y + t * 0.63 + 1.1 * waveCos(0.154 * X + t * 0.48),
        );
        const focus = 1 / (1 + 24 * (wave + 0.47 * cross) ** 2);
        const crest = 1 / (1 + 32 * (cross + 0.39 * wave) ** 2);
        const swell = 0.54 + 0.46 * waveCos(i * 0.048 + j * 0.064 + t * 0.52);
        const index = j * w + i;
        field[index] = min(1, (focus + 0.58 * crest) * (0.42 + 0.58 * swell));
        const dx = (i / w - 0.5) * 2;
        const edge = min(1, max(0, (dx * dx + dy * dy - 0.27) * 1.5));
        data[index * 4 + 3] = (field[index]! - 0.14) * edge * strength * 0.29 * 255;
      }
    }

    // Expand one alpha sample per cell, then cut the gaps in strips instead of drawing every dot.
    const mask = map.getContext("2d");
    const surface = layer.getContext("2d");
    if (!mask || !surface) return;
    mask.putImageData(this.pixels, 0, 0);
    mask.globalCompositeOperation = "source-in";
    mask.fillStyle = palette.surface;
    mask.fillRect(0, 0, w, h);
    const pitch = p * dpr;
    surface.imageSmoothingEnabled = false;
    surface.globalCompositeOperation = "copy";
    surface.drawImage(map, 0, 0, w * pitch, h * pitch);
    surface.globalCompositeOperation = "destination-out";
    const gap = pitch * (1 - 0.46);
    for (let x = 0; x <= w; x++) surface.fillRect(x * pitch - gap / 2, 0, gap, layer.height);
    for (let y = 0; y <= h; y++) surface.fillRect(0, y * pitch - gap / 2, layer.width, gap);
    ctx.drawImage(layer, 0, 0);
  }
}
