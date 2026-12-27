import "@fontsource/geist-mono/latin-600.css";
import { useEffect, useRef } from "react";
import { getRenderedAppearance, subscribeRenderedAppearance } from "../../../hooks/useTheme";
import { ReefEngine } from "./engine";
import { reefPalette } from "./palette";
import { readReefPreferences, subscribeReefPreferences } from "./preferences";

export function DraftReef({ active, preview = false }: { active: boolean; preview?: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The draft owns the engine's canvas, animation loop and pointer listeners.
  useEffect(() => {
    const layer = host.current;
    if (!active || !layer) return;

    const canvas = document.createElement("canvas");
    canvas.className = "block size-full";
    canvas.style.fontFamily = '"Geist Mono", ui-monospace, Menlo, monospace';
    layer.replaceChildren(canvas);
    const reef = new ReefEngine(
      canvas,
      reefPalette(getRenderedAppearance()),
      readReefPreferences(),
    );
    const stopPreferences = subscribeReefPreferences((value) => reef.setPreferences(value));
    // Two Omarchy themes can share a mode. Repaint without resetting the swim.
    const unsubscribe = subscribeRenderedAppearance(() => {
      reef.setPalette(reefPalette(getRenderedAppearance()));
    });

    return () => {
      stopPreferences();
      unsubscribe();
      reef.destroy();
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
        maskImage: preview
          ? "none"
          : "radial-gradient(ellipse 42% 32% at 50% 50%, rgb(0 0 0 / 10%), rgb(0 0 0 / 50%) 55%, black)",
      }}
    />
  );
}
