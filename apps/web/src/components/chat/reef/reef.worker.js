// Keep rasterization and the fixed-step simulation off the composer's thread.
import { AsciiRenderer } from "./renderer.js";
import { World } from "./world.js";

const world = new World();
const step = 1 / 60;
let renderer;
let frame = 0;
let last = 0;
let accumulator = 0;
let running = false;
let scale = 1;

function tick(now) {
  frame = requestAnimationFrame(tick);
  // Cap the decorative layer at 30 fps, including on high-refresh displays.
  if (now - last < 32) return;
  const dt = Math.min(0.08, (now - last) / 1000) * 0.88;
  last = now;
  accumulator += dt;
  while (accumulator >= step) {
    world.step(step);
    accumulator -= step;
  }
  renderer.render(world, dt);
}

// Canvas resolves T3's CSS colors, including OKLCH. Read only on palette changes.
const sample = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
function rgb(color) {
  sample.fillStyle = color;
  sample.fillRect(0, 0, 1, 1);
  return sample.getImageData(0, 0, 1, 1).data.slice(0, 3);
}

self.onmessage = ({ data }) => {
  switch (data.type) {
    case "init":
      renderer = new AsciiRenderer(data.canvas, data.canvas.getContext("2d"));
      break;
    case "theme":
      renderer.setTheme(rgb(data.background), rgb(data.foreground), rgb(data.accent));
      if (world.time) renderer.render(world, 0);
      break;
    case "size": {
      scale = Math.max(0.85, Math.min(2.35, 850 / Math.min(data.width, data.height)));
      const width = data.width * scale;
      const height = data.height * scale;
      renderer.resize(width, height, Math.max(1, Math.min(data.dpr, 2) / scale));
      world.resize(width, height, renderer.cellWidth, renderer.cellHeight);
      if (!world.time) {
        for (let i = 0; i < 50; i++) world.step(step);
      }
      renderer.render(world, step);
      break;
    }
    case "running":
      if (running === data.value) return;
      running = data.value;
      if (running) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(frame);
        world.pointer.active = false;
      }
      break;
    case "move":
      world.pointer.active = true;
      world.pointer.x = data.x * scale;
      world.pointer.y = data.y * scale;
      break;
    case "leave":
      world.pointer.active = false;
      break;
    case "splash":
      if (running) world.splash(data.x * scale, data.y * scale);
      break;
  }
};
