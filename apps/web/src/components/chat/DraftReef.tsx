import "@fontsource/geist-mono/latin-600.css";
import { OceanEngine } from "ascii-sharks";
import { useEffect, useRef } from "react";
import { getRenderedAppearance, subscribeRenderedAppearance } from "../../hooks/useTheme";
import { reefPalette } from "./reefPalette";

export function DraftReef({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The draft owns the engine's canvas, animation loop and pointer listeners.
  useEffect(() => {
    const layer = host.current;
    if (!active || !layer) return;

    const canvas = document.createElement("canvas");
    canvas.className = "block size-full";
    canvas.style.fontFamily = '"Geist Mono", ui-monospace, Menlo, monospace';
    layer.replaceChildren(canvas);
    const ocean = new OceanEngine(canvas, [], {
      theme: getRenderedAppearance(),
      drift: true,
      fish: 36,
    });
    // Omarchy can change colours while staying in dark mode. Keep the existing swim in progress.
    const repaint = () => {
      const theme = getRenderedAppearance();
      ocean.renderer.setTheme(theme, reefPalette(theme));
      ocean.renderer.render(ocean.world, 0);
    };
    repaint();
    const unsubscribe = subscribeRenderedAppearance(repaint);

    return () => {
      unsubscribe();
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
  }, [active]);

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
