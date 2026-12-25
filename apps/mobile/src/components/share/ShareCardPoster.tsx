import { forwardRef } from "react";
import { Text, View } from "react-native";
import Svg, { Line, Rect } from "react-native-svg";
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_SAFE_ZONE,
  SHARE_CARD_WIDTH,
} from "../../lib/shareCard/presets";
import type { LeaderboardShareViewModel, ShareCardPreset } from "../../lib/shareCard/types";
import { QrCodeSvg } from "./QrCodeSvg";

interface ShareCardPosterProps {
  viewModel: LeaderboardShareViewModel;
  preset: ShareCardPreset;
  showQr: boolean;
}

export const ShareCardPoster = forwardRef<View, ShareCardPosterProps>(function ShareCardPoster(
  { viewModel, preset, showQr },
  ref,
) {
  const { colors } = preset;

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        backgroundColor: preset.isTransparent ? "transparent" : colors.canvasBg,
        paddingTop: SHARE_CARD_SAFE_ZONE.top,
        paddingBottom: SHARE_CARD_SAFE_ZONE.bottom,
        paddingLeft: SHARE_CARD_SAFE_ZONE.left,
        paddingRight: SHARE_CARD_SAFE_ZONE.right,
        justifyContent: "center",
      }}
    >
      {!preset.isTransparent ? (
        <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
          <Svg width={SHARE_CARD_WIDTH} height={SHARE_CARD_HEIGHT}>
            <Rect
              x={56}
              y={56}
              width={SHARE_CARD_WIDTH - 112}
              height={SHARE_CARD_HEIGHT - 112}
              fill="none"
              stroke={colors.courtLine}
              strokeWidth={3}
            />
            <Line
              x1={SHARE_CARD_WIDTH / 2}
              y1={56}
              x2={SHARE_CARD_WIDTH / 2}
              y2={SHARE_CARD_HEIGHT - 56}
              stroke={colors.courtLine}
              strokeWidth={3}
            />
            <Line
              x1={56}
              y1={SHARE_CARD_HEIGHT * 0.34}
              x2={SHARE_CARD_WIDTH - 56}
              y2={SHARE_CARD_HEIGHT * 0.34}
              stroke={colors.courtLine}
              strokeWidth={3}
            />
            <Line
              x1={56}
              y1={SHARE_CARD_HEIGHT * 0.66}
              x2={SHARE_CARD_WIDTH - 56}
              y2={SHARE_CARD_HEIGHT * 0.66}
              stroke={colors.courtLine}
              strokeWidth={3}
            />
          </Svg>
        </View>
      ) : null}

      <View
        style={{
          flex: 1,
          marginVertical: 40,
          borderRadius: 48,
          backgroundColor: colors.cardBg,
          borderWidth: 4,
          borderColor: colors.cardBorder,
          padding: 64,
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text
            style={{
              color: colors.primary,
              fontSize: 34,
              fontWeight: "900",
              letterSpacing: 3,
            }}
          >
            ESMASH
          </Text>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 22 }}>
            <View
              style={{
                backgroundColor: colors.badgeBg,
                borderRadius: 999,
                paddingHorizontal: 28,
                paddingVertical: 12,
              }}
            >
              <Text
                style={{
                  color: colors.badgeText,
                  fontSize: 24,
                  fontWeight: "800",
                  letterSpacing: 2,
                }}
              >
                {viewModel.contextBadge}
              </Text>
            </View>

            {viewModel.guestBadge ? (
              <View
                style={{
                  backgroundColor: colors.badgeBg,
                  borderRadius: 999,
                  paddingHorizontal: 24,
                  paddingVertical: 12,
                }}
              >
                <Text
                  style={{
                    color: colors.muted,
                    fontSize: 24,
                    fontWeight: "800",
                    letterSpacing: 2,
                  }}
                >
                  {viewModel.guestBadge}
                </Text>
              </View>
            ) : null}
          </View>

          <Text
            numberOfLines={2}
            style={{
              color: colors.muted,
              fontSize: 30,
              fontWeight: "600",
              marginTop: 24,
            }}
          >
            {viewModel.contextTitle}
          </Text>
        </View>

        <View>
          <Text
            style={{
              color: colors.accent,
              fontSize: 128,
              fontWeight: "900",
              lineHeight: 140,
              letterSpacing: -3,
            }}
          >
            {viewModel.rankLabel}
          </Text>
          <Text
            numberOfLines={2}
            style={{
              color: colors.ink,
              fontSize: 66,
              fontWeight: "900",
              lineHeight: 76,
              marginTop: 12,
            }}
          >
            {viewModel.playerName}
          </Text>

          <View
            style={{
              marginTop: 48,
              borderRadius: 32,
              backgroundColor: colors.courtLine,
              paddingHorizontal: 36,
              paddingVertical: 32,
            }}
          >
            <Text
              style={{
                color: colors.primary,
                fontSize: 62,
                fontWeight: "900",
              }}
            >
              {viewModel.ratingLabel}
            </Text>
            <Text
              numberOfLines={2}
              style={{
                color: colors.muted,
                fontSize: 32,
                fontWeight: "600",
                marginTop: 10,
              }}
            >
              {viewModel.recordSummary}
            </Text>
          </View>
        </View>

        {showQr ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 32 }}>
            <QrCodeSvg
              value={viewModel.qrUrl}
              size={156}
              backgroundColor={colors.qrBg}
              foregroundColor={colors.qrFg}
              quietZone={14}
            />
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: colors.ink,
                  fontSize: 32,
                  fontWeight: "800",
                }}
              >
                esmash.app
              </Text>
              <Text
                style={{
                  color: colors.subtle,
                  fontSize: 26,
                  fontWeight: "600",
                  marginTop: 6,
                }}
              >
                Scan to join the court
              </Text>
            </View>
          </View>
        ) : (
          <Text
            style={{
              color: colors.subtle,
              fontSize: 28,
              fontWeight: "700",
              letterSpacing: 2,
            }}
          >
            BADMINTON RANKINGS · ESMASH
          </Text>
        )}
      </View>
    </View>
  );
});
