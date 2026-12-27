import { koiProfiles } from "../config";
import { bodyColumn, finShape } from "./body";
import type { Pose } from "./drift";

export const WAKE_LIFETIME = 1.27;
// Centre of each lobe near the tip in the 128 × 64 butterfly koi sprite.
const lobes = [
  [124, 8, -1],
  [120, 47.5, 1],
] as const;

type Fleck = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  colour: number;
  age: number;
  alpha: number;
  size: number;
};

export class TailWake {
  readonly flecks: Fleck[] = [];
  private tick = 0;

  step(nearby: readonly Pose[], dt: number) {
    for (const p of this.flecks) p.age += dt;
    while (this.flecks.length && this.flecks[0]!.age > WAKE_LIFETIME) this.flecks.shift();
    if (++this.tick % 3) return;
    for (const fish of nearby) {
      const { body, length, phase, colour, turn } = fish;
      for (const [col, row, side] of lobes) {
        const sample = bodyColumn(body, length, phase, col);
        const nx = sample.nx * side,
          ny = sample.ny * side;
        const angle = this.tick * 7.21 + nx * 4 + colour * 2.71;
        const energy = 0.085 + 0.82 * sample.drive + 0.16 * Math.min(1, Math.abs(turn));
        if (energy < 0.13 && Math.sin(angle) < 0.36) continue;
        const offset =
          finShape(koiProfiles[colour]!.fins, col, (row / 63 - 0.5) * 0.5).offset * length;
        const fan = side > 0 ? sample.right : sample.left;
        const distance = offset + side * (Math.abs(offset) - sample.flank) * fan;
        const spread = (0.17 + 0.058 * Math.sin(angle)) * length;
        const drift = 0.07 * length * Math.cos(angle);
        this.flecks.push({
          x: sample.cx + sample.nx * distance,
          y: sample.cy + sample.ny * distance,
          vx: nx * spread - ny * drift,
          vy: ny * spread + nx * drift,
          colour,
          age: 0,
          alpha: energy * (0.56 + 0.19 * Math.cos(angle)),
          size: 0.52 + 0.11 * Math.sin(angle),
        });
      }
    }
  }
}
