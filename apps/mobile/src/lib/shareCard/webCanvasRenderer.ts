import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, getSafeContentBounds } from "./presets";
import { generateQrMatrix } from "./qrMatrix";
import type { LeaderboardShareViewModel, ShareCardPreset } from "./types";

export interface Canvas2DContextLike {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign?: string;
  textBaseline?: string;
  clearRect: (x: number, y: number, w: number, h: number) => void;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  strokeRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  arc: (x: number, y: number, r: number, start: number, end: number) => void;
  quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => void;
  closePath: () => void;
  fill: () => void;
  stroke: () => void;
  fillText: (text: string, x: number, y: number, maxWidth?: number) => void;
  measureText?: (text: string) => { width: number };
}

function drawRoundedRect(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCourtLines(ctx: Canvas2DContextLike, strokeColor: string) {
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;
  // Outer court perimeter
  ctx.strokeRect(56, 56, SHARE_CARD_WIDTH - 112, SHARE_CARD_HEIGHT - 112);
  // Center service line
  ctx.beginPath();
  ctx.moveTo(SHARE_CARD_WIDTH / 2, 56);
  ctx.lineTo(SHARE_CARD_WIDTH / 2, SHARE_CARD_HEIGHT - 56);
  ctx.stroke();
  // Short service lines
  ctx.beginPath();
  ctx.moveTo(56, SHARE_CARD_HEIGHT * 0.34);
  ctx.lineTo(SHARE_CARD_WIDTH - 56, SHARE_CARD_HEIGHT * 0.34);
  ctx.moveTo(56, SHARE_CARD_HEIGHT * 0.66);
  ctx.lineTo(SHARE_CARD_WIDTH - 56, SHARE_CARD_HEIGHT * 0.66);
  ctx.stroke();
}

function drawPill(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  text: string,
  bgColor: string,
  textColor: string,
  font = "700 24px system-ui, -apple-system, sans-serif",
): number {
  ctx.font = font;
  const textWidth = ctx.measureText ? ctx.measureText(text).width : text.length * 14;
  const padX = 28;
  const height = 52;
  const width = Math.ceil(textWidth + padX * 2);
  drawRoundedRect(ctx, x, y, width, height, 26);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + height / 2);
  return width;
}

function drawQrCode(
  ctx: Canvas2DContextLike,
  url: string,
  x: number,
  y: number,
  boxSize: number,
  bgColor: string,
  fgColor: string,
) {
  const { size, modules } = generateQrMatrix(url);
  drawRoundedRect(ctx, x, y, boxSize, boxSize, 20);
  ctx.fillStyle = bgColor;
  ctx.fill();

  const quietZone = 14;
  const available = boxSize - quietZone * 2;
  const cell = available / size;
  ctx.fillStyle = fgColor;

  for (let row = 0; row < size; row += 1) {
    const rowData = modules[row]!;
    for (let col = 0; col < size; col += 1) {
      if (rowData[col]) {
        ctx.fillRect(
          x + quietZone + col * cell,
          y + quietZone + row * cell,
          Math.ceil(cell),
          Math.ceil(cell),
        );
      }
    }
  }
}

export function renderLeaderboardShareCanvas(
  ctx: Canvas2DContextLike,
  viewModel: LeaderboardShareViewModel,
  preset: ShareCardPreset,
  showQr: boolean,
): void {
  const safe = getSafeContentBounds();
  const { colors } = preset;

  ctx.clearRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  if (!preset.isTransparent) {
    ctx.fillStyle = colors.canvasBg;
    ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
    drawCourtLines(ctx, colors.courtLine);
  }

  // Main card container strictly inside IG/FB 9:16 safe zones
  const cardX = safe.x;
  const cardY = safe.y + 40;
  const cardW = safe.width;
  const cardH = safe.height - 80;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = colors.cardBg;
  ctx.fill();
  ctx.strokeStyle = colors.cardBorder;
  ctx.lineWidth = 4;
  ctx.stroke();

  const innerPad = 64;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;

  // Brand + context badge row
  ctx.textBaseline = "top";
  ctx.fillStyle = colors.primary;
  ctx.font = "900 34px system-ui, -apple-system, sans-serif";
  ctx.fillText("ESMASH", contentX, cardY + 64);

  const badgeWidth = drawPill(
    ctx,
    contentX,
    cardY + 124,
    viewModel.contextBadge,
    colors.badgeBg,
    colors.badgeText,
  );

  if (viewModel.guestBadge) {
    drawPill(
      ctx,
      contentX + badgeWidth + 16,
      cardY + 124,
      viewModel.guestBadge,
      colors.badgeBg,
      colors.muted,
    );
  }

  ctx.fillStyle = colors.muted;
  ctx.font = "600 30px system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(viewModel.contextTitle, contentX, cardY + 202, contentW);

  // Hero rank & player name
  ctx.fillStyle = colors.accent;
  ctx.font = "900 132px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.rankLabel, contentX, cardY + 300, contentW);

  ctx.fillStyle = colors.ink;
  ctx.font = "900 68px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.playerName, contentX, cardY + 468, contentW);

  // ELO & Record block
  const statsY = cardY + 600;
  drawRoundedRect(ctx, contentX, statsY, contentW, 200, 32);
  ctx.fillStyle = colors.courtLine;
  ctx.fill();

  ctx.fillStyle = colors.primary;
  ctx.font = "900 64px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.ratingLabel, contentX + 36, statsY + 36, contentW - 72);

  ctx.fillStyle = colors.muted;
  ctx.font = "600 32px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.recordSummary, contentX + 36, statsY + 122, contentW - 72);

  // Footer: QR watermark & esmash.app
  const footerY = cardY + cardH - 220;
  if (showQr) {
    const qrSize = 156;
    drawQrCode(ctx, viewModel.qrUrl, contentX, footerY, qrSize, colors.qrBg, colors.qrFg);
    ctx.fillStyle = colors.ink;
    ctx.font = "800 32px system-ui, -apple-system, sans-serif";
    ctx.fillText("esmash.app", contentX + qrSize + 32, footerY + 36);
    ctx.fillStyle = colors.subtle;
    ctx.font = "600 26px system-ui, -apple-system, sans-serif";
    ctx.fillText("Scan to join the court", contentX + qrSize + 32, footerY + 86);
  } else {
    ctx.fillStyle = colors.subtle;
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.fillText("BADMINTON RANKINGS · ESMASH", contentX, footerY + 110);
  }
}
