import "@fontsource/geist-mono/latin-600.css";
import { OceanEngine } from "ascii-sharks";
import { HERO_SHARKS } from "ascii-sharks/pages/query";
import { useEffect, useRef } from "react";
import { useRenderedAppearance } from "../../hooks/useTheme";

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
    const ocean = new OceanEngine(canvas, HERO_SHARKS, { theme, contain: true });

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
