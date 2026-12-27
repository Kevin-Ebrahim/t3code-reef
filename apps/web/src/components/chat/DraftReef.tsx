import { useEffect, useRef } from "react";
import { observeResize } from "../../lib/observeResize";
import { subscribeRenderedAppearance } from "../../hooks/useTheme";

export function DraftReef({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Own the transferred canvas and worker only while the draft hero is active.
  useEffect(() => {
    const layer = host.current;
    const conversation = layer?.parentElement;
    if (
      !active ||
      !layer ||
      !conversation ||
      !HTMLCanvasElement.prototype.transferControlToOffscreen
    )
      return;

    const canvas = document.createElement("canvas");
    canvas.className = "block size-full";
    const worker = new Worker(new URL("./reef/reef.worker.js", import.meta.url), {
      type: "module",
    });
    const surface = canvas.transferControlToOffscreen();
    worker.postMessage({ type: "init", canvas: surface }, [surface]);
    layer.replaceChildren(canvas);

    const theme = () => {
      const styles = getComputedStyle(document.documentElement);
      worker.postMessage(
        {
          type: "theme",
          background: styles.getPropertyValue("--background").trim(),
          foreground: styles.getPropertyValue("--foreground").trim(),
          accent: styles.getPropertyValue("--primary").trim(),
        },
        [],
      );
    };
    theme();
    const unsubscribe = subscribeRenderedAppearance(theme);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let sized = false;
    const update = () => {
      worker.postMessage(
        {
          type: "running",
          value: visible && sized && !document.hidden && !reduced.matches,
        },
        [],
      );
    };
    const stopResize = observeResize(layer, (entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      sized = rect.width > 0 && rect.height > 0;
      if (sized) {
        worker.postMessage(
          {
            type: "size",
            width: rect.width,
            height: rect.height,
            dpr: window.devicePixelRatio,
          },
          [],
        );
      }
      update();
    });
    const intersection = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? false;
      update();
    });
    intersection.observe(layer);
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    reduced.addEventListener("change", update, options);
    document.addEventListener("visibilitychange", update, options);
    const leave = () => worker.postMessage({ type: "leave" }, []);
    const pointer = (event: PointerEvent) => {
      if (reduced.matches || !visible || event.pointerType === "touch") return;
      const bounds = layer.getBoundingClientRect();
      worker.postMessage(
        {
          type: event.type === "pointerdown" ? "splash" : "move",
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
        },
        [],
      );
    };
    conversation.addEventListener("pointermove", pointer, options);
    conversation.addEventListener("pointerdown", pointer, options);
    conversation.addEventListener("pointerleave", leave, options);
    window.addEventListener("blur", leave, options);
    return () => {
      events.abort();
      unsubscribe();
      stopResize();
      intersection.disconnect();
      worker.terminate();
      if (reduced.matches || !canvas.isConnected || document.hidden) {
        canvas.remove();
      } else {
        const fade = canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 160,
          easing: "ease-out",
          fill: "forwards",
        });
        fade.onfinish = () => canvas.remove();
      }
    };
  }, [active]);

  return (
    <div
      ref={host}
      aria-hidden="true"
      data-draft-reef=""
      className="pointer-events-none absolute inset-0 overflow-hidden opacity-75"
      style={{
        maskImage:
          "radial-gradient(ellipse 49% 42% at 50% 46%, transparent 14%, #0002 43%, #000b 72%, black 96%)",
      }}
    />
  );
}
