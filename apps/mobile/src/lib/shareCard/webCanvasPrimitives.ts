import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, getSafeContentBounds } from "./presets";
import { getAppHostLabel } from "../env";
import { generateQrMatrix } from "./qrMatrix";
import type { ShareCardPreset, ShareCardViewModel } from "./types";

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

export interface CanvasCardLayout {
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  contentX: number;
  contentW: number;
  bodyTopY: number;
  footerY: number;
}

export function drawRoundedRect(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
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

export function drawCourtLines(
  ctx: Canvas2DContextLike,
  strokeColor: string,
  glowColor?: string,
): void {
  if (glowColor) {
    ctx.beginPath();
    ctx.arc(SHARE_CARD_WIDTH / 2, 260, 520, 0, Math.PI * 2);
    ctx.fillStyle = glowColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(SHARE_CARD_WIDTH / 2, 260, 320, 0, Math.PI * 2);
    ctx.fillStyle = strokeColor;
    ctx.fill();
  }
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, SHARE_CARD_WIDTH - 112, SHARE_CARD_HEIGHT - 112);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(104, 56);
  ctx.lineTo(104, SHARE_CARD_HEIGHT - 56);
  ctx.moveTo(SHARE_CARD_WIDTH - 104, 56);
  ctx.lineTo(SHARE_CARD_WIDTH - 104, SHARE_CARD_HEIGHT - 56);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(SHARE_CARD_WIDTH / 2, 56);
  ctx.lineTo(SHARE_CARD_WIDTH / 2, SHARE_CARD_HEIGHT - 56);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(56, SHARE_CARD_HEIGHT * 0.34);
  ctx.lineTo(SHARE_CARD_WIDTH - 56, SHARE_CARD_HEIGHT * 0.34);
  ctx.moveTo(56, SHARE_CARD_HEIGHT * 0.66);
  ctx.lineTo(SHARE_CARD_WIDTH - 56, SHARE_CARD_HEIGHT * 0.66);
  ctx.stroke();
}

export function drawPill(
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
): void {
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

export function drawCardShellAndHeader(
  ctx: Canvas2DContextLike,
  viewModel: ShareCardViewModel,
  preset: ShareCardPreset,
  secondaryBadge?: string | null,
): CanvasCardLayout {
  const safe = getSafeContentBounds();
  const { colors } = preset;

  ctx.clearRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  if (!preset.isTransparent) {
    ctx.fillStyle = colors.canvasBg;
    ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
    drawCourtLines(ctx, colors.courtLine, colors.badgeBg);
  }

  const cardX = safe.x;
  const cardY = safe.y + 32;
  const cardW = safe.width;
  const cardH = safe.height - 64;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = colors.cardBg;
  ctx.fill();
  ctx.strokeStyle = colors.cardBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top accent bar inside the poster card
  drawRoundedRect(ctx, cardX + 24, cardY + 3, cardW - 48, 10, 5);
  ctx.fillStyle = colors.primary;
  ctx.fill();

  const innerPad = 64;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;

  ctx.textBaseline = "top";
  ctx.fillStyle = colors.ink;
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

  if (secondaryBadge) {
    drawPill(
      ctx,
      contentX + badgeWidth + 16,
      cardY + 124,
      secondaryBadge,
      colors.courtLine,
      colors.ink,
    );
  }

  ctx.fillStyle = colors.muted;
  ctx.font = "600 30px system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(viewModel.contextTitle, contentX, cardY + 202, contentW);

  ctx.fillStyle = colors.courtLine;
  ctx.fillRect(contentX, cardY + 260, contentW, 2);

  return {
    cardX,
    cardY,
    cardW,
    cardH,
    contentX,
    contentW,
    bodyTopY: cardY + 296,
    footerY: cardY + cardH - 220,
  };
}

export function drawCardFooter(
  ctx: Canvas2DContextLike,
  viewModel: ShareCardViewModel,
  preset: ShareCardPreset,
  layout: CanvasCardLayout,
  showQr: boolean,
): void {
  const { colors } = preset;
  const { contentX, contentW, footerY } = layout;

  ctx.fillStyle = colors.courtLine;
  ctx.fillRect(contentX, footerY - 30, contentW, 2);

  ctx.textBaseline = "top";
  if (showQr) {
    const qrSize = 152;
    drawQrCode(ctx, viewModel.qrUrl, contentX, footerY, qrSize, colors.qrBg, colors.qrFg);
    ctx.fillStyle = colors.primary;
    ctx.font = "800 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("SCAN TO JOIN THE COURT", contentX + qrSize + 32, footerY + 34);
    ctx.fillStyle = colors.ink;
    ctx.font = "900 34px system-ui, -apple-system, sans-serif";
    ctx.fillText(getAppHostLabel(), contentX + qrSize + 32, footerY + 72);
  } else {
    ctx.fillStyle = colors.subtle;
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(viewModel.footerTagline, contentX, footerY + 110);
  }
}
