// Movement adapted from Koi Fetch (4a6f4cb) and record-ponds.py.
import { koiProfiles, reefConfig } from "../config";
import { TAU, clamp } from "./math";
const { min, max, hypot, sin, cos, atan2, abs, exp } = Math;
export const KOI_NODES = 20;
const angle = (n: number) => Math.atan2(sin(n), cos(n));
type Point = [number, number];
export type Pose = {
  id: number;
  nodes: Point[];
  length: number;
  phase: number;
  speed: number;
  turn: number;
  strokes: number;
  glide: number;
  colour: number;
  alpha: number;
};

export function power(beat: number, strokes: number, glide: number) {
  const cycle = strokes + glide;
  const p = (((beat / TAU) % cycle) + cycle) % cycle;
  const x = clamp(min(p, strokes - p) / 0.35, 0, 1);
  return x * x * (3 - 2 * x);
}
// Arc-length parameterization of the closed cubic B-splines in record-ponds.py.
class Course {
  points: Point[] = [];
  dist = [0];
  length = 0;
  constructor(knots: Point[], w: number, h: number) {
    const p = this.points,
      count = knots.length;
    for (let i = 0; i < count; i++) {
      const a = knots[(i + count - 1) % count]!;
      const b = knots[i]!;
      const c = knots[(i + 1) % count]!;
      const d = knots[(i + 2) % count]!;
      for (let k = 0; k < 64; k++) {
        const t = k / 64,
          x = t * t,
          y = x * t;
        const axis = (j: 0 | 1) =>
          ((1 - t) ** 3 * a[j] +
            (3 * y - 6 * x + 4) * b[j] +
            (-3 * y + 3 * x + 3 * t + 1) * c[j] +
            y * d[j]) /
          6;
        p.push([axis(0) * w, axis(1) * h]);
      }
    }
    p.push(p[0]!);
    for (let i = 1; i < p.length; i++) {
      const [x, y] = p[i]!;
      const [lastX, lastY] = p[i - 1]!;
      this.length += hypot(x - lastX, y - lastY);
      this.dist.push(this.length);
    }
  }
  at(s: number): Point {
    s = ((s % this.length) + this.length) % this.length;
    let lo = 0,
      hi = this.dist.length - 1;
    while (hi - lo > 1) {
      const m = (hi + lo) >> 1;
      if (this.dist[m]! <= s) lo = m;
      else hi = m;
    }
    const a = this.points[lo]!,
      b = this.points[hi]!,
      t = (s - this.dist[lo]!) / (this.dist[hi]! - this.dist[lo]!);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
}
type Pointer = { active: boolean; x: number; y: number };
type Sample = { point: Point; d: number };
class Swimmer {
  private readonly profile: (typeof koiProfiles)[number];
  course: Course;
  distance: number;
  direction: number;
  phase: number;
  strokes: number;
  glide: number;
  speed: number;
  cruise: number;
  length: number;

  slip = 0;
  slipRate = 0;
  avoidance = 0;
  travel = 0;
  trail: Sample[] = [];
  head: Point;
  constructor(
    private readonly i: number,
    private readonly w: number,
    private readonly h: number,
    private readonly scale: number,
    previous?: Swimmer,
  ) {
    this.profile = koiProfiles[i % koiProfiles.length]!;
    const { knots, start, period, dir, pad: margin, length, phase, strokes, glide } = this.profile;
    // Leave room for the whole fan of the tail at the outside of each bend.
    const pad = margin * scale;
    const inset = (axis: 0 | 1, extent: number) => {
      const xs = knots.map((pair) => pair[axis]);
      const low = min(...xs),
        high = max(...xs);
      const from = max(low, pad / extent),
        to = min(high, 1 - pad / extent);
      return (v: number) => from + ((v - low) * (to - from)) / (high - low);
    };
    const x = inset(0, w),
      y = inset(1, h);
    this.course = new Course(
      knots.map(([u, v]) => [x(u), y(v)]),
      w,
      h,
    );
    this.direction = dir;
    const lap = previous
      ? previous.distance / previous.course.length
      : start + Math.floor(i / koiProfiles.length) * 0.381966;
    this.distance = lap * this.course.length;
    this.cruise = (this.course.length / period) * reefConfig.koi.speed;
    this.length = length * scale;
    this.phase = previous?.phase ?? phase;
    this.strokes = strokes;
    this.glide = glide;
    this.speed = this.cruise;
    this.head = this.course.at(this.distance);
    for (let j = 95; j >= 0; j--) {
      const d = (-j * this.length) / 88;
      this.trail.push({ point: this.course.at(this.distance + d * dir), d });
    }
  }
  step(dt: number, t: number, mouse: Pointer) {
    const { course, i, direction: dir, scale: s } = this;
    const rhythm = i * 1.74;
    this.phase +=
      dt *
      TAU *
      reefConfig.koi.speed *
      this.profile.frequency *
      (1 + 0.056 * cos(0.69 * t + rhythm));
    const thrust = power(this.phase, this.strokes, this.glide);
    const surge = 0.79 + 0.305 * thrust;
    const pace = 1 + 0.116 * sin(t * (0.38 + i * 0.043) + rhythm) + 0.053 * cos(t * 0.86 + i);
    this.speed += (this.cruise * pace * surge - this.speed) * (1 - exp(-2.6 * dt));
    this.distance += dir * dt * this.speed;
    const p = course.at(this.distance),
      before = course.at(this.distance - dir * s),
      after = course.at(this.distance + dir * s);
    const heading = atan2(after[1] - before[1], after[0] - before[0]);
    const dx = cos(heading),
      dy = sin(heading),
      nx = -dy,
      ny = dx;
    // An approaching cursor deflects the head, then each joint follows the detour.
    // Lock one side for a pass so a moving pointer cannot flip the turn.
    let target = 0;
    const reach = (i < 2 ? 30 : 24) * s;
    if (mouse.active) {
      const rx = mouse.x - p[0],
        ry = mouse.y - p[1];
      const ahead = rx * dx + ry * dy,
        side = rx * nx + ry * ny;
      const dist = hypot(ahead * 0.77, side);
      if (dist < reach * 1.32 && ahead > -reach * 0.68) {
        if (!this.avoidance) {
          const inward = nx * (this.w / 2 - p[0]) + ny * (this.h / 2 - p[1]) >= 0 ? 1 : -1;
          this.avoidance = abs(side) < 3 * s ? inward : side > 0 ? -1 : 1;
          const margin = (sign: number) =>
            min(
              p[0] + sign * nx * 10 * s,
              this.w - p[0] - sign * nx * 10 * s,
              p[1] + sign * ny * 10 * s,
              this.h - p[1] - sign * ny * 10 * s,
            );
          if (margin(this.avoidance) < 6 * s) this.avoidance = -this.avoidance;
        }
        const influence = clamp(1 - dist / (reach * 1.32), 0, 1);
        target = this.avoidance * reach * 0.44 * influence * influence * (3 - 2 * influence);
      } else this.avoidance = 0;
    } else this.avoidance = 0;
    const stiffness = target ? 4.3 : 2.25;
    this.slipRate += (stiffness ** 2 * (target - this.slip) - 2 * stiffness * this.slipRate) * dt;
    this.slip += this.slipRate * dt;
    const pad = 6.4 * s;
    const next: Point = [
      clamp(p[0] + nx * this.slip, pad, this.w - pad),
      clamp(p[1] + ny * this.slip, pad, this.h - pad),
    ];
    const vx = next[0] - this.head[0],
      vy = next[1] - this.head[1];
    const step = hypot(vx, vy);
    if (step < 1e-6) return;
    this.head = next;
    this.travel += step;
    this.trail.push({ point: next, d: this.travel });
    while (this.trail.length > 2 && this.trail[1]!.d < this.travel - this.length - 0.2)
      this.trail.shift();
  }
  pose(t: number): Pose {
    const { trail, i } = this;
    const nodes: Point[] = [];
    let j = trail.length - 2;
    // Resample by distance so a glide or detour never stretches the body.
    for (let k = 0; k < KOI_NODES; k++) {
      const d = this.travel - (k * this.length) / (KOI_NODES - 1);
      while (j > 0 && trail[j]!.d > d) j--;
      const a = trail[j]!,
        b = trail[j + 1]!;
      const f = clamp((d - a.d) / (b.d - a.d), 0, 1);
      nodes.push([
        a.point[0] + f * (b.point[0] - a.point[0]),
        a.point[1] + f * (b.point[1] - a.point[1]),
      ]);
    }
    const a = nodes[0]!,
      b = nodes[1]!,
      c = nodes[2]!;
    const bend = angle(atan2(a[1] - b[1], a[0] - b[0]) - atan2(b[1] - c[1], b[0] - c[0]));
    const turn = (bend * this.speed * (KOI_NODES - 1)) / this.length;
    const alpha = this.profile.alpha + this.profile.variation * sin(0.31 * t + i * 2.26);
    return {
      id: i,
      nodes,
      turn,
      colour: i % koiProfiles.length,
      alpha,
      length: this.length,
      phase: this.phase,
      speed: this.speed,
      strokes: this.strokes,
      glide: this.glide,
    };
  }
}

export class DriftSchool {
  readonly pitch: number;
  readonly width: number;
  readonly height: number;
  private swimmers: Swimmer[];
  poses: Pose[];
  constructor(width: number, height: number, time: number, previous?: DriftSchool) {
    this.pitch = clamp(min(width, height) / 116, 2.8, 6.8);
    const w = width / this.pitch,
      h = height / this.pitch;
    this.width = Math.ceil(w / 2) * 2;
    this.height = Math.ceil(h / 4) * 4;
    const scale = min(1, w / 120, h / 124);
    this.swimmers = Array.from(
      { length: reefConfig.koi.count },
      (_, i) => new Swimmer(i, w, h, scale, previous?.swimmers[i]),
    );
    this.poses = this.sample(time);
  }
  step(dt: number, time: number, pointer: Pointer) {
    const mouse = {
      x: pointer.x / this.pitch,
      y: pointer.y / this.pitch,
      active: pointer.active && reefConfig.koi.cursorAvoidance,
    };
    for (const fish of this.swimmers) fish.step(dt, time, mouse);
    this.poses = this.sample(time);
  }
  private sample(time: number) {
    return this.swimmers.map((fish) => fish.pose(time)).sort((a, b) => a.alpha - b.alpha);
  }
}
