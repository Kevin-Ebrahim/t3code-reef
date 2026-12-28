import { observeResize } from "~/lib/observeResize";
import { ReefRenderer } from "./renderer";
import { World } from "./simulation/world";
import type { ReefPalette } from "./palette";
import type { ReefPreferences } from "./preferences";

const STEP = 1 / 60;
const MAX_STEPS = 4;
// Rounded frame timestamps and 59.94 Hz displays can straddle a 60 Hz tick.
const STEP_TOLERANCE = 0.0002;

export class ReefEngine {
  private readonly world: World;
  private readonly renderer: ReefRenderer;
  private raf = 0;
  private last: number | null = null;
  private acc = 0;
  private visible = true;
  private paused = false;
  private reducedMotion: MediaQueryList;
  private readonly stopObservingResize: () => void;
  private intersectionObserver: IntersectionObserver;
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    palette: ReefPalette,
    preferences: ReefPreferences,
  ) {
    this.world = new World(preferences);
    this.renderer = new ReefRenderer(canvas, palette);
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    this.stopObservingResize = observeResize(canvas, () => this.resize());
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      const visible = entry?.isIntersecting ?? false;
      if (this.visible === visible) return;
      this.visible = visible;
      this.schedule();
    });
    this.intersectionObserver.observe(canvas);

    document.addEventListener("visibilitychange", this.schedule);
    this.reducedMotion.addEventListener("change", this.onMotionPreference);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
    window.addEventListener("blur", this.onPointerLeave);

    this.resize();
    // Canvas text can't trigger a webfont load; once the mono face is in, redraw.
    document.fonts?.load(`600 16px ${getComputedStyle(canvas).fontFamily}`).then(() => {
      if (!this.disposed && this.reducedMotion.matches) this.drawStill();
    });
    this.schedule();
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) this.onPointerLeave();
    else if (this.reducedMotion.matches) this.renderer.render(this.world, 0);
    this.schedule();
  }

  setPreferences(value: ReefPreferences) {
    this.world.setPreferences(value);
    if (!this.paused) this.renderer.render(this.world, 0);
  }

  setPalette(palette: ReefPalette) {
    this.renderer.setPalette(palette);
    if (!this.paused) this.renderer.render(this.world, 0);
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.stopObservingResize();
    this.intersectionObserver.disconnect();
    document.removeEventListener("visibilitychange", this.schedule);
    this.reducedMotion.removeEventListener("change", this.onMotionPreference);
    window.removeEventListener("pointermove", this.onPointerMove);
    document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
    window.removeEventListener("blur", this.onPointerLeave);
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // ResizeObserver repeats the initial size. Keep the second pass that settles the reduced-motion still.
    if (!this.reducedMotion.matches && this.renderer.hasSize(rect.width, rect.height, dpr)) return;
    this.renderer.resize(rect.width, rect.height, dpr);
    this.world.resize(rect.width, rect.height, this.renderer.cellWidth, this.renderer.cellHeight);
    if (this.reducedMotion.matches) this.drawStill();
    else this.renderer.render(this.world, 0);
  }

  private schedule = () => {
    cancelAnimationFrame(this.raf);
    if (
      this.disposed ||
      this.paused ||
      document.hidden ||
      !this.visible ||
      this.reducedMotion.matches
    )
      return;
    this.last = null;
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  };

  private frame = (now: number) => {
    this.acc += this.last === null ? STEP : (now - this.last) / 1000;
    this.last = now;
    const steps = Math.min(MAX_STEPS, Math.floor((this.acc + STEP_TOLERANCE) / STEP));
    if (steps > 0) {
      this.acc -= steps * STEP;
      if (steps === MAX_STEPS || this.acc < STEP_TOLERANCE) this.acc = 0;
      if (this.world.drift) {
        for (let i = 0; i < steps; i++) this.world.step(STEP);
        this.renderer.render(this.world, steps * STEP);
      }
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Let the ecosystem settle, then show a single frame. */
  private drawStill() {
    if (this.world.time === 0 && this.world.width > 0) {
      const settle = 90;
      for (let i = 0; i < settle; i++) this.world.step(STEP);
    }
    this.renderer.render(this.world, STEP);
  }

  private onMotionPreference = () => {
    if (this.reducedMotion.matches) {
      cancelAnimationFrame(this.raf);
      this.drawStill();
    } else {
      this.schedule();
    }
  };

  private toLocal(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    return { x, y, inside };
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.paused) return;
    // Moving over the composer should not divert a fish passing underneath.
    if (e.target instanceof Element && e.target.closest('[data-slot="composer-shell"]')) {
      this.onPointerLeave();
      return;
    }
    const { x, y, inside } = this.toLocal(e);
    const p = this.world.pointer;
    p.x = x;
    p.y = y;
    p.active = inside && e.pointerType !== "touch";
  };

  private onPointerLeave = () => {
    this.world.pointer.active = false;
  };
}
