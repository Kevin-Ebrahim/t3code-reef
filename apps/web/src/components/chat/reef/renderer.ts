import { paintGrid } from "./grid";
import { Caustics } from "./koi/lighting";
import { KoiRaster } from "./koi/raster";
import type { ReefPalette } from "./palette";
import { clamp } from "./simulation/math";
import { WAKE_LIFETIME } from "./simulation/wake";
import type { World } from "./simulation/world";

export class ReefRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bg = document.createElement("canvas");
  private readonly fontFamily: string;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private cols = 0;
  private rows = 0;
  private cw = 0;
  private ch = 0;
  private energy = new Float32Array(0);
  private energyTmp = new Float32Array(0);
  private fishStamp = new Uint32Array(0);
  private frameId = 0;
  private readonly fishBuckets: number[][];
  private koi?: KoiRaster;
  private caustics: Caustics | undefined;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private palette: ReefPalette,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.fontFamily = getComputedStyle(canvas).fontFamily;
    this.fishBuckets = palette.minnows.map(() => []);
  }

  setPalette(palette: ReefPalette) {
    this.palette = palette;
    this.paintBackground();
  }

  get cellWidth() {
    return this.cw;
  }
  get cellHeight() {
    return this.ch;
  }

  hasSize(width: number, height: number, dpr: number) {
    return this.width === width && this.height === height && this.dpr === dpr;
  }

  resize(width: number, height: number, dpr: number) {
    const prevCols = this.cols;
    const prevRows = this.rows;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.cw = clamp(Math.round(width / 124), 8, 13);
    this.ch = Math.round(this.cw * 1.45);
    this.cols = Math.ceil(width / this.cw);
    this.rows = Math.ceil(height / this.ch);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.bg.width = this.canvas.width;
    this.bg.height = this.canvas.height;

    const n = this.cols * this.rows;
    if (this.cols !== prevCols || this.rows !== prevRows) {
      this.energy = new Float32Array(n);
      this.energyTmp = new Float32Array(n);
      this.fishStamp = new Uint32Array(n);
    }
    this.paintBackground();
  }

  private paintBackground() {
    const g = this.bg.getContext("2d");
    if (g && this.cols)
      paintGrid(g, this.width, this.height, this.cw, this.ch, this.dpr, this.palette);
  }

  render(world: World, dt: number) {
    const { ctx, dpr, ch, palette } = this;
    const school = world.drift;
    if (!school) return;
    if (dt > 0) {
      this.depositWake(world);
      this.diffuse(dt);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    const strength = world.preferences.intensity / 100;
    const lighting = strength === 0 ? "off" : world.preferences.lighting;
    if (lighting === "caustics") {
      this.caustics ??= new Caustics();
      this.caustics.draw(ctx, school, palette, world.time, strength, dpr);
    } else {
      this.caustics = undefined;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.markFish(world);
    this.drawTailWake(world, school.pitch);
    this.drawWake();
    ctx.font = `600 ${Math.round(ch * 0.74)}px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    this.drawFish();
    if (!this.koi || this.koi.w !== school.width || this.koi.h !== school.height) {
      this.koi = new KoiRaster(school.width, school.height);
    }
    for (const fish of school.poses) {
      this.koi.draw(
        ctx,
        school.pitch,
        palette,
        fish,
        lighting,
        strength,
        world.time,
        this.caustics?.light,
      );
    }
    ctx.globalAlpha = 1;
  }

  private cellIndex(x: number, y: number) {
    const c = Math.floor(x / this.cw);
    const r = Math.floor(y / this.ch);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  private depositWake(world: World) {
    const { energy } = this;
    for (const f of world.fish) {
      const i = this.cellIndex(f.x + f.detour.x, f.y + f.detour.y);
      if (i >= 0)
        energy[i] = Math.min(1.6, energy[i]! + 0.012 + Math.max(f.alarm, f.detour.glint) * 0.03);
    }
    if (world.pointer.active) {
      const col = Math.floor(world.pointer.x / this.cw);
      const row = Math.floor(world.pointer.y / this.ch);
      for (let r = Math.max(0, row - 1); r <= Math.min(this.rows - 1, row + 1); r++) {
        for (let c = Math.max(0, col - 1); c <= Math.min(this.cols - 1, col + 1); c++) {
          const d = Math.hypot(c - col, (r - row) * 1.4);
          if (d > 1.5) continue;
          const j = r * this.cols + c;
          energy[j] = Math.min(1.6, energy[j]! + 0.08 * (1 - d / 2));
        }
      }
    }
  }

  /** Blur + decay so wakes spread out like ripples and fade. */
  private diffuse(dt: number) {
    const { cols, rows, energy, energyTmp: tmp } = this;
    const decay = Math.exp(-dt * 1.5);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const l = c > 0 ? energy[i - 1]! : energy[i]!;
        const rt = c < cols - 1 ? energy[i + 1]! : energy[i]!;
        const u = r > 0 ? energy[i - cols]! : energy[i]!;
        const d = r < rows - 1 ? energy[i + cols]! : energy[i]!;
        tmp[i] = (energy[i]! * 4 + l + rt + u + d) * 0.125 * decay;
      }
    }
    this.energy = tmp;
    this.energyTmp = energy;
  }

  private drawTailWake(world: World, pitch: number) {
    const { ctx, palette } = this;
    for (const p of world.wake.flecks) {
      const u = p.age / WAKE_LIFETIME;
      const span = 1 - Math.exp(-p.age * 1.65);
      const x = Math.round(p.x + span * p.vx) + 0.5,
        y = Math.round(p.y + span * p.vy) + 0.5;
      const size = pitch * p.size * (1 - 0.34 * u);
      ctx.fillStyle = palette.koi[p.colour]![5]!;
      ctx.globalAlpha = p.alpha * Math.min(1, 0.45 + u * 9) * (1 - u) ** 1.22;
      ctx.fillRect(x * pitch - size / 2, y * pitch - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  private drawWake() {
    const { ctx, cols, cw, ch, energy, palette } = this;
    const size = Math.max(2, Math.round(cw * 0.19)) + 1;
    for (let i = 0; i < energy.length; i++) {
      const e = energy[i]!;
      if (e <= 0.45 || this.fishStamp[i] === this.frameId) continue;
      const level = Math.min(Math.floor((e - 0.45) * 5), palette.wake.length - 1);
      ctx.fillStyle = palette.wake[level]!;
      const col = i % cols,
        row = Math.floor(i / cols);
      ctx.fillRect(
        Math.round(col * cw + cw * 0.66 - size / 2),
        Math.round(row * ch + ch * 0.64 - size / 2),
        size,
        size,
      );
    }
  }

  private markFish(world: World) {
    const { fishStamp, fishBuckets } = this;
    const frame = ++this.frameId;
    for (const bucket of fishBuckets) bucket.length = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const f of world.fish) {
        if ((f.depth > 0.78 ? 0 : 1) !== pass) continue;
        const i = this.cellIndex(f.x + f.detour.x, f.y + f.detour.y);
        if (i < 0 || fishStamp[i] === frame) continue;
        fishStamp[i] = frame;
        const glint = clamp(Math.abs(f.turn) / 3.5, 0, 1);
        const v =
          0.3 + (0.4 * (f.depth - 0.55)) / 0.45 + 0.3 * Math.max(glint, f.alarm, f.detour.glint);
        fishBuckets[clamp(Math.floor(v * fishBuckets.length), 0, fishBuckets.length - 1)]!.push(i);
      }
    }
  }

  private drawFish() {
    const { ctx, cw, ch, cols, fishBuckets } = this;
    for (let b = 0; b < fishBuckets.length; b++) {
      const bucket = fishBuckets[b]!;
      if (!bucket.length) continue;
      ctx.fillStyle = this.palette.minnows[b]!;
      for (const i of bucket) {
        ctx.fillText("-", (i % cols) * cw + cw / 2, ((i / cols) | 0) * ch + ch / 2 + 1);
      }
    }
  }
}
