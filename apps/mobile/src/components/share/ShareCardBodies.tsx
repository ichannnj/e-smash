import { Text, View } from "react-native";
import type {
  LeaderboardShareViewModel,
  MatchVictoryShareViewModel,
  RivalryShareViewModel,
  ShareCardPresetColors,
} from "../../lib/shareCard/types";
export { ClubRecapCardBody } from "./ClubRecapCardBody";

export function LeaderboardCardBody({
  viewModel,
  colors,
}: {
  viewModel: LeaderboardShareViewModel;
  colors: ShareCardPresetColors;
}) {
  const rankFontSize = viewModel.isRanked ? (viewModel.rankLabel.length > 3 ? 136 : 164) : 104;
  const rankLineHeight = rankFontSize + 10;
  const rankTracking = viewModel.isRanked ? -5 : -2;

  return (
    <View style={{ gap: 40 }}>
      <View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            color: colors.accent,
            fontSize: rankFontSize,
            fontWeight: "900",
            lineHeight: rankLineHeight,
            letterSpacing: rankTracking,
            fontVariant: ["tabular-nums"],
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
            letterSpacing: -1.5,
            marginTop: 12,
          }}
        >
          {viewModel.playerName}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 32,
          borderWidth: 2,
          borderColor: colors.cardBorder,
          backgroundColor: colors.courtLine,
          paddingHorizontal: 36,
          paddingVertical: 34,
          gap: 28,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: colors.muted,
              fontSize: 22,
              fontWeight: "800",
              letterSpacing: 2,
            }}
          >
            RATING
          </Text>
          <Text
            style={{
              color: colors.primary,
              fontSize: 54,
              fontWeight: "900",
              marginTop: 8,
              fontVariant: ["tabular-nums"],
            }}
          >
            {viewModel.ratingLabel}
          </Text>
        </View>

        <View style={{ width: 2, height: 84, backgroundColor: colors.cardBorder }} />

        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: colors.muted,
              fontSize: 22,
              fontWeight: "800",
              letterSpacing: 2,
            }}
          >
            RECORD
          </Text>
          <Text
            numberOfLines={2}
            style={{
              color: colors.ink,
              fontSize: 34,
              fontWeight: "800",
              marginTop: 10,
              fontVariant: ["tabular-nums"],
            }}
          >
            {viewModel.recordSummary}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function MatchVictoryCardBody({
  viewModel,
  colors,
}: {
  viewModel: MatchVictoryShareViewModel;
  colors: ShareCardPresetColors;
}) {
  return (
    <View style={{ gap: 28 }}>
      <View>
        <Text
          numberOfLines={2}
          style={{
            color: colors.accent,
            fontSize: 82,
            fontWeight: "900",
            lineHeight: 92,
            letterSpacing: -2,
          }}
        >
          {viewModel.winnerLabel}
        </Text>
        {viewModel.playerName ? (
          <Text
            numberOfLines={1}
            style={{
              color: colors.ink,
              fontSize: 40,
              fontWeight: "800",
              marginTop: 10,
            }}
          >
            {viewModel.playerName}
          </Text>
        ) : null}
      </View>

      <View
        style={{
          borderRadius: 32,
          borderWidth: 2,
          borderColor: colors.cardBorder,
          backgroundColor: colors.courtLine,
          paddingHorizontal: 36,
          paddingVertical: 30,
          gap: 18,
        }}
      >
        {viewModel.sets.length === 0 ? (
          <Text style={{ color: colors.ink, fontSize: 52, fontWeight: "900" }}>
            {viewModel.scoreSummary}
          </Text>
        ) : (
          viewModel.sets.slice(0, 3).map((set) => (
            <View
              key={set.setLabel}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={{ color: colors.muted, fontSize: 30, fontWeight: "700" }}>
                {set.setLabel}
              </Text>
              <Text style={{ color: colors.ink, fontSize: 48, fontWeight: "900" }}>
                {set.scoreLabel}
              </Text>
            </View>
          ))
        )}
      </View>

      {viewModel.ratingBadge ? (
        <View
          style={{
            alignSelf: "flex-start",
            borderRadius: 999,
            backgroundColor: colors.badgeBg,
            paddingHorizontal: 32,
            paddingVertical: 14,
          }}
        >
          <Text style={{ color: colors.primary, fontSize: 32, fontWeight: "800" }}>
            {viewModel.ratingBadge}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function RivalryCardBody({
  viewModel,
  colors,
}: {
  viewModel: RivalryShareViewModel;
  colors: ShareCardPresetColors;
}) {
  const pillTextColor = viewModel.statusTone === "trailing" ? "#F87171" : colors.accent;

  return (
    <View style={{ gap: 28 }}>
      <View>
        <Text
          style={{
            color: colors.primary,
            fontSize: 22,
            fontWeight: "800",
            letterSpacing: 3,
          }}
        >
          HEAD-TO-HEAD
        </Text>
        <Text
          numberOfLines={2}
          style={{
            color: colors.ink,
            fontSize: 62,
            fontWeight: "900",
            lineHeight: 72,
            marginTop: 8,
          }}
        >
          vs {viewModel.opponentName}
        </Text>
        <Text
          style={{
            color: colors.accent,
            fontSize: 120,
            fontWeight: "900",
            lineHeight: 130,
            letterSpacing: -3,
            marginTop: 12,
            fontVariant: ["tabular-nums"],
          }}
        >
          {viewModel.recordLabel}
        </Text>
      </View>

      <View
        style={{
          borderRadius: 32,
          borderWidth: 2,
          borderColor: colors.cardBorder,
          backgroundColor: colors.courtLine,
          paddingHorizontal: 36,
          paddingVertical: 32,
          gap: 24,
        }}
      >
        <View
          style={{
            alignSelf: "flex-start",
            borderRadius: 999,
            backgroundColor: colors.badgeBg,
            paddingHorizontal: 28,
            paddingVertical: 12,
          }}
        >
          <Text style={{ color: pillTextColor, fontSize: 28, fontWeight: "800" }}>
            {viewModel.leadBadge}
          </Text>
        </View>

        <View
          style={{
            height: 22,
            width: "100%",
            borderRadius: 11,
            backgroundColor: colors.cardBorder,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              height: "100%",
              width: `${viewModel.winRate}%`,
              borderRadius: 11,
              backgroundColor: colors.primary,
            }}
          />
        </View>

        <Text style={{ color: colors.muted, fontSize: 30, fontWeight: "700" }}>
          {viewModel.winRateLabel}
        </Text>
      </View>
    </View>
  );
}
