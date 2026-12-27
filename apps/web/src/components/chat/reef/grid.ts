import { reefConfig } from "./config";
import type { ReefPalette } from "./palette";

// Draw on the cached canvas in device pixels to keep the grid one pixel wide.
export function paintGrid(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  cw: number,
  ch: number,
  dpr: number,
  palette: ReefPalette,
) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = palette.background;
  g.fillRect(0, 0, W, H);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = palette.grid;
  g.lineWidth = 1;
  g.beginPath();
  for (let c = 0; c <= Math.ceil(W / cw); c++) {
    const x = Math.round(c * cw * dpr) + 0.5;
    g.moveTo(x, 0);
    g.lineTo(x, H * dpr);
  }
  for (let r = 0; r <= Math.ceil(H / ch); r++) {
    const y = Math.round(r * ch * dpr) + 0.5;
    g.moveTo(0, y);
    g.lineTo(W * dpr, y);
  }
  g.stroke();

  if (!reefConfig.grid.fadeCenter) return;
  const w = W * dpr,
    h = H * dpr;
  g.setTransform(w * 0.66, 0, 0, h * 0.63, w / 2, h / 2);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  pool.addColorStop(0.31, palette.fade[0]);
  pool.addColorStop(0.58, palette.fade[1]);
  pool.addColorStop(0.94, palette.fade[2]);
  g.fillStyle = pool;
  g.fillRect(-1, -1, 2, 2);
}
