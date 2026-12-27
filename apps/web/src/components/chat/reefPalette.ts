import { paintGrid, type Palette, type Theme } from "ascii-sharks";
import "culori/css";
import { converter } from "culori/fn";
import {
  getStandardThemeColors,
  getThemeColorVariable,
  type ThemeColorRole,
} from "../../themePalette";

type RGB = Palette["fish"];
const rgb = converter("rgb");
const oklch = converter("oklch");

function mix(a: RGB, b: RGB, fraction: number): RGB {
  const channel = (x: number, y: number) => Math.round(x + (y - x) * fraction);
  return [channel(a[0], b[0]), channel(a[1], b[1]), channel(a[2], b[2])];
}

function css(color: RGB, alpha = 1) {
  return `rgb(${color.join(" ")} / ${alpha})`;
}

// Paint the grid once into the engine's background cache. Fade only the lines near the prompt.
function submerged(canvas: RGB, theme: Theme): typeof paintGrid {
  return (ctx, width, height, cw, ch, dpr) => {
    ctx.save();
    paintGrid(
      ctx,
      width,
      height,
      cw,
      ch,
      dpr,
      theme === "dark" ? "rgb(255 255 255 / 3.2%)" : "rgb(0 0 0 / 4%)",
    );
    const w = width * dpr;
    const h = height * dpr;
    ctx.setTransform(w * 0.66, 0, 0, h * 0.63, w / 2, h / 2);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    pool.addColorStop(0.31, css(canvas));
    pool.addColorStop(0.58, css(canvas, 0.73));
    pool.addColorStop(0.94, css(canvas, 0));
    ctx.fillStyle = pool;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
}

export function reefPalette(theme: Theme): Palette {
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
  const cool = read("accent", -36);
  const warm = mix(read("error"), read("warning"), 0.28);

  // Shared shadows and highlights keep the species related. Only the midtones diverge.
  // Cache the 256 brightness levels so a frame only needs a lookup per cell.
  function ramp(tint: RGB) {
    const middle = mix(canvas, tint, 0.84);
    return Array.from({ length: 256 }, (_, level) => {
      if (level < 48) return css(mix(canvas, shadow, level / 48));
      if (level < 145) return css(mix(shadow, middle, (level - 48) / 97));
      return css(mix(middle, highlight, (level - 145) / 110));
    });
  }
  const hammer = ramp(mix(accent, text, 0.34));
  const whale = ramp(mix(accent, cool, 0.72));
  const thresher = ramp(mix(accent, warm, 0.78));
  const glint = css(mix(accent, highlight, 0.53));
  const spot = css(highlight);
  return {
    bg: css(canvas),
    grid: submerged(canvas, theme),
    fish: mix(canvas, text, 0.8),
    wake: mix(accent, cool, 0.44),
    wakeAlpha: 0.72,
    heatHot: highlight,
    heatCool: warm,
    glyphLit: css(canvas),
    glyphShadow: css(mix(canvas, accent, 0.08)),
    eye: spot,
    fleck: glint,
    spot,
    mouth: css(text),
    accents: [glint, css(accent), spot],
    tone: (level, _r, _g, _b, kind) => {
      const colors = kind === "whale" ? whale : kind === "thresher" ? thresher : hammer;
      return colors[Math.round(level)] ?? spot;
    },
    line: css(text),
  };
}
