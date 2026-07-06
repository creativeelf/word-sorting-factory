import { getLevelConfig } from "./rounds";
import type { GameSnapshot } from "./types";

const RESOLVE_ANIM_MS = 380;
const TOP_MARGIN = 46;
const BIN_AREA_HEIGHT = 118;
const TILE_COLOR = "#6c8cff";

function laneCenterX(width: number, lane: number): number {
  const laneWidth = width / 3;
  return laneWidth * (lane + 0.5);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
): number {
  let size = startSize;
  while (size > 11) {
    ctx.font = `700 ${size}px 'Segoe UI', system-ui, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

export function drawGame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  now: number,
  snapshot: GameSnapshot,
  beltOffset: number,
): void {
  ctx.clearRect(0, 0, width, height);

  // background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#1b1f2a");
  bg.addColorStop(1, "#11141c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const binLineY = height - BIN_AREA_HEIGHT;

  // conveyor stripes in the fall zone
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, TOP_MARGIN - 10, width, binLineY - TOP_MARGIN + 10);
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 2;
  const stripeGap = 40;
  for (let y = -stripeGap; y < binLineY + stripeGap; y += stripeGap) {
    const yy = y + (beltOffset % stripeGap);
    ctx.beginPath();
    ctx.moveTo(0, yy);
    ctx.lineTo(width, yy);
    ctx.stroke();
  }
  ctx.restore();

  // lane divider lines
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let lane = 1; lane < 3; lane++) {
    const x = (width / 3) * lane;
    ctx.beginPath();
    ctx.moveTo(x, TOP_MARGIN - 10);
    ctx.lineTo(x, binLineY);
    ctx.stroke();
  }

  // words
  const cfg = getLevelConfig(snapshot.level);
  const fallDurationMs = cfg.fallDurationMs / snapshot.speedMultiplier;
  const fallSpan = binLineY - 20 - TOP_MARGIN;

  for (const fw of snapshot.words) {
    const elapsed = now - fw.spawnedAt;
    const rawT = elapsed / fallDurationMs;
    const clampedT = Math.min(rawT, 1);
    let y = TOP_MARGIN + clampedT * fallSpan;
    const x = laneCenterX(width, fw.lane);
    let alpha = 1;
    let scale = 1;
    let shakeX = 0;

    if (fw.resolved && fw.resolvedAt !== undefined) {
      const p = Math.min((now - fw.resolvedAt) / RESOLVE_ANIM_MS, 1);
      if (fw.outcome === "correct") {
        alpha = 1 - p;
        scale = 1 - 0.3 * p;
        y -= p * 22;
      } else if (fw.outcome === "wrong") {
        alpha = 1 - p;
        shakeX = Math.sin(p * 40) * (1 - p) * 8;
      } else {
        alpha = 1 - p;
        y = TOP_MARGIN + Math.min(rawT, 1.35) * fallSpan;
      }
    }

    const tileW = Math.min(width / 3 - 16, 130);
    const tileH = 46;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + shakeX, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRect(ctx, -tileW / 2, -tileH / 2, tileW, tileH, 10);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = TILE_COLOR;
    roundRect(ctx, -tileW / 2, -tileH / 2, tileW, tileH, 10);
    ctx.stroke();

    ctx.fillStyle = "#f4f6fb";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fontSize = fitFontSize(ctx, fw.word.text, tileW - 16, 17);
    ctx.font = `700 ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
    ctx.fillText(fw.word.text, 0, 1);

    ctx.restore();
  }

  // bins
  const binW = width / 3;
  for (let i = 0; i < 3; i++) {
    const bx = binW * i;
    const isFlash = snapshot.flashBin === i;
    const flashColor =
      snapshot.flashKind === "correct" ? "#3ddc84" : "#ff6b6b";

    ctx.save();
    ctx.fillStyle = isFlash ? `${flashColor}33` : "rgba(255,255,255,0.05)";
    roundRect(ctx, bx + 8, binLineY + 8, binW - 16, BIN_AREA_HEIGHT - 24, 14);
    ctx.fill();
    ctx.lineWidth = isFlash ? 3 : 1.5;
    ctx.strokeStyle = isFlash ? flashColor : "rgba(255,255,255,0.18)";
    roundRect(ctx, bx + 8, binLineY + 8, binW - 16, BIN_AREA_HEIGHT - 24, 14);
    ctx.stroke();

    ctx.fillStyle = "#dfe4f3";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = snapshot.bins[i].label;
    const fontSize = fitFontSize(ctx, label, binW - 24, 16);
    ctx.font = `700 ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
    ctx.fillText(label, bx + binW / 2, binLineY + BIN_AREA_HEIGHT / 2 + 2);
    ctx.restore();
  }

  // bin line
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, binLineY);
  ctx.lineTo(width, binLineY);
  ctx.stroke();
}
