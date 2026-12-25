import {
  drawCardFooter,
  drawCardShellAndHeader,
  drawPill,
  drawRoundedRect,
  type Canvas2DContextLike,
  type CanvasCardLayout,
} from "./webCanvasPrimitives";
import type {
  ClubRecapShareViewModel,
  LeaderboardShareViewModel,
  MatchVictoryShareViewModel,
  RivalryShareViewModel,
  ShareCardPreset,
  ShareCardViewModel,
} from "./types";

export type { Canvas2DContextLike } from "./webCanvasPrimitives";

function renderLeaderboardBody(
  ctx: Canvas2DContextLike,
  viewModel: LeaderboardShareViewModel,
  preset: ShareCardPreset,
  layout: CanvasCardLayout,
): void {
  const { colors } = preset;
  const { cardY, contentX, contentW } = layout;

  const rankFontSize = viewModel.isRanked ? (viewModel.rankLabel.length > 3 ? 136 : 160) : 104;
  ctx.textBaseline = "top";
  ctx.fillStyle = colors.accent;
  ctx.font = `900 ${rankFontSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(viewModel.rankLabel, contentX, cardY + 318, contentW);

  ctx.fillStyle = colors.ink;
  ctx.font = "900 66px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.playerName, contentX, cardY + 492, contentW);

  const statsY = cardY + 610;
  drawRoundedRect(ctx, contentX, statsY, contentW, 196, 32);
  ctx.fillStyle = colors.courtLine;
  ctx.fill();
  ctx.strokeStyle = colors.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  const colW = (contentW - 104) / 2;
  ctx.fillStyle = colors.muted;
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("RATING", contentX + 36, statsY + 34, colW);

  ctx.fillStyle = colors.primary;
  ctx.font = "900 54px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.ratingLabel, contentX + 36, statsY + 72, colW);

  ctx.fillStyle = colors.cardBorder;
  ctx.fillRect(contentX + contentW / 2, statsY + 42, 2, 112);

  const rightX = contentX + contentW / 2 + 32;
  ctx.fillStyle = colors.muted;
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("RECORD", rightX, statsY + 34, colW);

  ctx.fillStyle = colors.ink;
  ctx.font = "800 34px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.recordSummary, rightX, statsY + 78, colW);
}

function renderMatchVictoryBody(
  ctx: Canvas2DContextLike,
  viewModel: MatchVictoryShareViewModel,
  preset: ShareCardPreset,
  layout: CanvasCardLayout,
): void {
  const { colors } = preset;
  const { cardY, contentX, contentW } = layout;

  ctx.textBaseline = "top";
  ctx.fillStyle = colors.accent;
  ctx.font = "900 84px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.winnerLabel, contentX, cardY + 296, contentW);

  if (viewModel.playerName) {
    ctx.fillStyle = colors.ink;
    ctx.font = "800 40px system-ui, -apple-system, sans-serif";
    ctx.fillText(viewModel.playerName, contentX, cardY + 396, contentW);
  }

  const setsY = cardY + 468;
  const rowCount = Math.max(1, viewModel.sets.length);
  const boxHeight = Math.min(280, 64 + rowCount * 68);
  drawRoundedRect(ctx, contentX, setsY, contentW, boxHeight, 32);
  ctx.fillStyle = colors.courtLine;
  ctx.fill();

  if (viewModel.sets.length === 0) {
    ctx.fillStyle = colors.ink;
    ctx.font = "900 54px system-ui, -apple-system, sans-serif";
    ctx.fillText(viewModel.scoreSummary, contentX + 36, setsY + 36, contentW - 72);
  } else {
    viewModel.sets.slice(0, 3).forEach((set, idx) => {
      const rowY = setsY + 34 + idx * 68;
      ctx.fillStyle = colors.muted;
      ctx.font = "700 30px system-ui, -apple-system, sans-serif";
      ctx.fillText(set.setLabel, contentX + 36, rowY + 8, 160);

      ctx.fillStyle = colors.ink;
      ctx.font = "900 48px system-ui, -apple-system, sans-serif";
      ctx.fillText(set.scoreLabel, contentX + 220, rowY, contentW - 256);
    });
  }

  if (viewModel.ratingBadge) {
    const badgeY = setsY + boxHeight + 36;
    drawPill(
      ctx,
      contentX,
      badgeY,
      viewModel.ratingBadge,
      colors.badgeBg,
      colors.primary,
      "800 32px system-ui, -apple-system, sans-serif",
    );
  }
}

function renderRivalryBody(
  ctx: Canvas2DContextLike,
  viewModel: RivalryShareViewModel,
  preset: ShareCardPreset,
  layout: CanvasCardLayout,
): void {
  const { colors } = preset;
  const { cardY, contentX, contentW } = layout;

  ctx.textBaseline = "top";
  ctx.fillStyle = colors.primary;
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("HEAD-TO-HEAD", contentX, cardY + 296, contentW);

  ctx.fillStyle = colors.ink;
  ctx.font = "900 62px system-ui, -apple-system, sans-serif";
  ctx.fillText(`vs ${viewModel.opponentName}`, contentX, cardY + 334, contentW);

  ctx.fillStyle = colors.accent;
  ctx.font = "900 120px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.recordLabel, contentX, cardY + 422, contentW);

  const statsY = cardY + 572;
  drawRoundedRect(ctx, contentX, statsY, contentW, 230, 32);
  ctx.fillStyle = colors.courtLine;
  ctx.fill();
  ctx.strokeStyle = colors.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  const pillColor = viewModel.statusTone === "trailing" ? "#F87171" : colors.accent;
  drawPill(
    ctx,
    contentX + 36,
    statsY + 32,
    viewModel.leadBadge,
    colors.badgeBg,
    pillColor,
    "800 28px system-ui, -apple-system, sans-serif",
  );

  // Win percentage progress bar
  const barX = contentX + 36;
  const barY = statsY + 112;
  const barW = contentW - 72;
  const barH = 22;
  drawRoundedRect(ctx, barX, barY, barW, barH, 11);
  ctx.fillStyle = colors.cardBorder;
  ctx.fill();

  const fillW = Math.max(barH, Math.round((barW * viewModel.winRate) / 100));
  if (viewModel.winRate > 0) {
    drawRoundedRect(ctx, barX, barY, Math.min(barW, fillW), barH, 11);
    ctx.fillStyle = colors.primary;
    ctx.fill();
  }

  ctx.textBaseline = "top";
  ctx.fillStyle = colors.muted;
  ctx.font = "700 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.winRateLabel, contentX + 36, statsY + 158, contentW - 72);
}

function renderClubRecapBody(
  ctx: Canvas2DContextLike,
  viewModel: ClubRecapShareViewModel,
  preset: ShareCardPreset,
  layout: CanvasCardLayout,
): void {
  const { colors } = preset;
  const { cardY, contentX, contentW } = layout;

  ctx.textBaseline = "top";
  ctx.fillStyle = colors.ink;
  ctx.font = "900 54px system-ui, -apple-system, sans-serif";
  ctx.fillText(viewModel.roomName, contentX, cardY + 288, contentW);

  ctx.fillStyle = colors.primary;
  ctx.font = "800 28px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `${viewModel.matchCountLabel} · ${viewModel.participantCountLabel}`,
    contentX,
    cardY + 358,
    contentW,
  );

  let cursorY = cardY + 424;

  const drawSection = (title: string, lines: string[]) => {
    if (lines.length === 0) return;
    const height = 56 + lines.length * 44 + 24;
    drawRoundedRect(ctx, contentX, cursorY, contentW, height, 24);
    ctx.fillStyle = colors.courtLine;
    ctx.fill();

    ctx.textBaseline = "top";
    ctx.fillStyle = colors.accent;
    ctx.font = "800 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(title, contentX + 28, cursorY + 22, contentW - 56);

    ctx.fillStyle = colors.ink;
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    lines.forEach((line, idx) => {
      ctx.fillText(line, contentX + 28, cursorY + 60 + idx * 44, contentW - 56);
    });
    cursorY += height + 20;
  };

  drawSection(
    "TOP WINNERS",
    viewModel.topWinners.map((w) => `${w.name}${w.isGuest ? " (Guest)" : ""} · ${w.record}`),
  );
  drawSection(
    "RATING MOVERS",
    viewModel.ratingMovers.map((m) => `${m.name} · ${m.deltaLabel}`),
  );
  drawSection(
    "NOTABLE UPSETS",
    viewModel.notableUpsets.map((u) => `${u.summary} (${u.gapLabel})`),
  );

  if (
    viewModel.topWinners.length === 0 &&
    viewModel.ratingMovers.length === 0 &&
    viewModel.notableUpsets.length === 0
  ) {
    drawSection("SESSION SUMMARY", [`${viewModel.matchCountLabel} completed`]);
  }
}

export function renderShareCardCanvas(
  ctx: Canvas2DContextLike,
  viewModel: ShareCardViewModel,
  preset: ShareCardPreset,
  showQr: boolean,
): void {
  const secondaryBadge =
    viewModel.template === "leaderboard"
      ? viewModel.guestBadge
      : viewModel.template === "rivalry"
        ? viewModel.matchTypeLabel
        : viewModel.template === "match-victory"
          ? viewModel.formatLabel
          : null;

  const layout = drawCardShellAndHeader(ctx, viewModel, preset, secondaryBadge);

  switch (viewModel.template) {
    case "leaderboard":
      renderLeaderboardBody(ctx, viewModel, preset, layout);
      break;
    case "match-victory":
      renderMatchVictoryBody(ctx, viewModel, preset, layout);
      break;
    case "rivalry":
      renderRivalryBody(ctx, viewModel, preset, layout);
      break;
    case "club-recap":
      renderClubRecapBody(ctx, viewModel, preset, layout);
      break;
  }

  drawCardFooter(ctx, viewModel, preset, layout, showQr);
}

export function renderLeaderboardShareCanvas(
  ctx: Canvas2DContextLike,
  viewModel: LeaderboardShareViewModel,
  preset: ShareCardPreset,
  showQr: boolean,
): void {
  renderShareCardCanvas(ctx, viewModel, preset, showQr);
}
