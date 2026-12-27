import type { Pose } from "./drift";
import { clamp } from "./math";
import type { Fish } from "./world";

function smooth(value: number) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

// Keep the underlying school together. The visible detour unwinds as the tail passes.
export class Detour {
  x = 0;
  y = 0;
  glint = 0;
  private vx = 0;
  private vy = 0;
  private sides: number[] = [];

  step(fish: Fish, nearby: readonly Pose[], pitch: number, dt: number) {
    const px = fish.x / pitch,
      py = fish.y / pitch;
    let x = 0,
      y = 0;
    for (const { nodes, length, id } of nearby) {
      if (
        Math.abs(px - nodes[0]![0]) > length * 1.5 ||
        Math.abs(py - nodes[0]![1]) > length * 1.5
      ) {
        this.sides[id] = 0;
        continue;
      }
      let distance = Infinity,
        side = 0,
        along = 0,
        nx = 0,
        ny = 0;
      // Project onto the nearest section, extending the nose for advance warning.
      const stride = 3;
      for (let j = 0; j + stride < nodes.length; j += stride) {
        const a = nodes[j]!,
          b = nodes[j + stride]!;
        const dx = b[0] - a[0],
          dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const ax = px - a[0],
          ay = py - a[1];
        const t = clamp((ax * dx + ay * dy) / (len * len), j ? 0 : -4, 1);
        const d = (ax - dx * t) ** 2 + (ay - dy * t) ** 2;
        if (d >= distance) continue;
        distance = d;
        nx = -dy / len;
        ny = dx / len;
        side = ax * nx + ay * ny;
        along = (j + stride * t) / (nodes.length - 1);
      }
      if (distance > length * length * 0.25 || along < -0.55) {
        this.sides[id] = 0;
        continue;
      }
      const weight = smooth((along + 0.5) / 0.53) * smooth((1 - along) / 0.35);
      if (!this.sides[id] && weight > 0.015) this.sides[id] = Math.sign(side) || 1;
      const sign = this.sides[id] ?? 0;
      const gap = length * (0.19 + 0.075 * fish.depth + 0.025 * Math.sin(fish.phase * 0.12));
      const amount =
        weight *
        smooth(1 - Math.abs(side) / (length * 0.49)) *
        clamp(gap - sign * side * 0.56, 0, length * 0.33) *
        sign *
        pitch;
      x += amount * nx;
      y += amount * ny;
    }
    const k = Math.hypot(x, y) > Math.hypot(this.x, this.y) ? 8 : 4.7;
    this.vx += dt * (k * k * (x - this.x) - 2 * k * this.vx);
    this.vy += dt * (k * k * (y - this.y) - 2 * k * this.vy);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.glint = Math.min(
      0.97,
      Math.hypot(this.vx, this.vy) / (pitch * 11) + Math.hypot(this.x, this.y) / (pitch * 23),
    );
  }
}
