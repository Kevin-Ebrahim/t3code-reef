import "culori/css";
import { converter } from "culori/fn";
import {
  getStandardThemeColors,
  getThemeColorVariable,
  type ThemeColorRole,
  type ThemeAppearance,
} from "../../../themePalette";

import { reefConfig } from "./config";
import { blendSteps, pigments } from "./koi/markings";
type RGB = [number, number, number];
const rgb = converter("rgb");
const oklch = converter("oklch");

function mix(a: RGB, b: RGB, fraction: number): RGB {
  const channel = (x: number, y: number) => Math.round(x + (y - x) * fraction);
  return [channel(a[0], b[0]), channel(a[1], b[1]), channel(a[2], b[2])];
}

function css(color: RGB, alpha = 1) {
  return `rgb(${color.join(" ")} / ${alpha})`;
}

export function reefPalette(theme: ThemeAppearance) {
  const styles = getComputedStyle(document.documentElement);
  const defaults = getStandardThemeColors(theme);
  const read = (role: ThemeColorRole, hueOffset = 0): RGB => {
    const value = styles.getPropertyValue(getThemeColorVariable(role)).trim() || defaults[role];
    const color = oklch(value) ?? oklch(defaults[role]);
    if (!color) throw new Error(`Invalid Reef theme colour for ${role}`);
    const { r, g, b } = rgb({ ...color, h: (color.h ?? 0) + hueOffset });
    const byte = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255);
    return [byte(r), byte(g), byte(b)];
  };
  const canvas = read("canvas");
  const text = read("text");
  const accent = read("accent");
  const highlight = mix(text, read("terminalCursor"), 0.65);
  const shadow = mix(canvas, accent, 0.2);
  const cool = read("accent", reefConfig.colours.coolHueShift);
  const warm = mix(read("error"), read("warning"), 0.28);

  // The raster uses seven levels per tint. Only recompute them on theme changes.
  function ramp(tint: RGB) {
    const middle = mix(canvas, tint, 0.84);
    return [52, 78, 107, 136, 162, 195, 230].map((level) =>
      css(
        level < 145
          ? mix(shadow, middle, (level - 48) / 97)
          : mix(middle, highlight, (level - 145) / 110),
      ),
    );
  }
  const { warmTint, coolTint, silverTint, roseMix } = reefConfig.colours;
  const copper = ramp(mix(accent, warm, warmTint));
  const blue = ramp(mix(accent, cool, coolTint));
  const silver = ramp(mix(accent, text, silverTint));
  const rose = copper.map(
    (colour, i) => `color-mix(in srgb, ${colour} ${roseMix * 100}%, ${silver[i]})`,
  );
  const koi = [copper, blue, silver, rose];
  const tints = {
    pearl: mix(mix(highlight, [255, 255, 255], 0.46), accent, 0.085),
    ink: mix(canvas, mix(text, accent, 0.24), 0.33),
    red: mix(warm, read("error"), 0.74),
    gold: mix(accent, highlight, 0.14),
  };
  const shades = [0.37, 0.49, 0.64, 0.77, 0.89, 1, 1.08];
  const coats = koi.map((base) =>
    shades.map((light, level) => {
      // Index zero is the unmarked fin. Each pigment follows with five coverage steps.
      const colours = [base[level]!];
      for (const pigment of pigments) {
        const ink = css(
          mix(canvas, tints[pigment], pigment === "ink" ? 0.46 + 0.58 * light : light),
        );
        for (let step = 1; step < blendSteps; step++) {
          colours.push(`color-mix(in srgb, ${ink} ${(100 * step) / blendSteps}%, ${base[level]})`);
        }
        colours.push(ink);
      }
      return colours;
    }),
  );
  const fish = mix(canvas, text, 0.8);
  const wake = mix(accent, cool, 0.44);
  const { opacity, lightOpacity } = reefConfig.grid;
  return {
    reflection: css(mix(highlight, [255, 255, 255], 0.86)),
    surface: css(mix(highlight, accent, 0.17)),
    shadowOpacity: theme === "dark" ? 1 : 0.32,
    background: css(canvas),
    grid: theme === "dark" ? css([255, 255, 255], opacity) : css([0, 0, 0], lightOpacity),
    fade: [css(canvas), css(canvas, 0.73), css(canvas, 0)] as const,
    minnows: [0.28, 0.42, 0.58, 0.74, 0.9].map((alpha) => css(fish, alpha)),
    wake: Array.from({ length: 6 }, (_, i) => css(wake, (0.72 * (i + 1)) / 6)),
    koi,
    coats,
  };
}
export type ReefPalette = ReturnType<typeof reefPalette>;
