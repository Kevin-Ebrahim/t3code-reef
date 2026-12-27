import "@fontsource/geist-mono/latin-600.css";
import { OceanEngine, type SharkSpec } from "ascii-sharks";
import { useEffect, useRef } from "react";
import { useRenderedAppearance } from "../../hooks/useTheme";

const sharks: SharkSpec[] = [
  { kind: "greathammer", size: 0.95 },
  { kind: "whale", size: 0.88 },
  { kind: "thresher", size: 0.85 },
];

export function DraftReef({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useRenderedAppearance();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The draft owns the engine's canvas, animation loop and pointer listeners.
  useEffect(() => {
    const layer = host.current;
    if (!active || !layer) return;

    const canvas = document.createElement("canvas");
    canvas.className = "block size-full";
    canvas.style.fontFamily = '"Geist Mono", ui-monospace, Menlo, monospace';
    // Blend the demo's black or paper background into T3 without retinting the engine's palette.
    canvas.style.mixBlendMode = theme === "dark" ? "screen" : "multiply";
    layer.replaceChildren(canvas);
    // Keep 40% of the demo's area-based population, including its lower and upper limits.
    const { width, height } = canvas.getBoundingClientRect();
    const fish = Math.max(34, Math.min(136, Math.round((width * height) / 11000)));
    const ocean = new OceanEngine(canvas, sharks, { theme, contain: true, fish });

    return () => {
      ocean.destroy();
      if (
        !canvas.isConnected ||
        document.hidden ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        canvas.remove();
        return;
      }
      const fade = canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 160,
        easing: "ease-out",
        fill: "forwards",
      });
      fade.onfinish = () => canvas.remove();
    };
  }, [active, theme]);

  return (
    <div
      ref={host}
      aria-hidden="true"
      data-draft-reef=""
      className="pointer-events-none absolute inset-0 isolate overflow-hidden bg-background empty:hidden"
      style={{
        // Inverse alpha of the reference demo's central pool.
        maskImage:
          "radial-gradient(ellipse 42% 32% at 50% 50%, rgb(0 0 0 / 10%), rgb(0 0 0 / 50%) 55%, black)",
      }}
    />
  );
}
