import "@fontsource/geist-mono/latin-600.css";
import { use, useEffect, useRef } from "react";
import { getRenderedAppearance, subscribeRenderedAppearance } from "../../../hooks/useTheme";
import { HiddenThreadContext } from "../backgroundThread";
import { ReefEngine } from "./engine";
import { reefPalette } from "./palette";
import { readReefPreferences, subscribeReefPreferences } from "./preferences";

export function DraftReef({ active, preview = false }: { active: boolean; preview?: boolean }) {
  const hidden = use(HiddenThreadContext);
  const engine = useRef<ReefEngine | null>(null);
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
    engine.current = reef;
    const stopPreferences = subscribeReefPreferences((value) => reef.setPreferences(value));
    // Two Omarchy themes can share a mode. Repaint without resetting the swim.
    const unsubscribe = subscribeRenderedAppearance(() => {
      reef.setPalette(reefPalette(getRenderedAppearance()));
    });

    return () => {
      stopPreferences();
      unsubscribe();
      engine.current = null;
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

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep the same pond while a route modal covers the draft.
  useEffect(() => {
    if (active) engine.current?.setPaused(hidden);
  }, [active, hidden]);

  return (
    <div
      ref={host}
      aria-hidden="true"
      data-draft-reef=""
      className="pointer-events-none absolute inset-0 isolate overflow-hidden bg-background empty:hidden [--reef-heading:calc(50%-7rem)] [@media(max-height:34rem)]:[--reef-heading:calc(100%-15rem)]"
      style={{
        // Mirror the draft headline's two positions. The composer glass hides the fish itself.
        maskImage: preview
          ? "none"
          : "radial-gradient(ellipse 21rem 7rem at 50% var(--reef-heading), rgb(0 0 0 / 8%) 20%, rgb(0 0 0 / 18%) 52%, black)",
      }}
    />
  );
}
