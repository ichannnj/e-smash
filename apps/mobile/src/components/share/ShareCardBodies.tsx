import { Text, View } from "react-native";
import type {
  ClubRecapShareViewModel,
  LeaderboardShareViewModel,
  MatchVictoryShareViewModel,
  RivalryShareViewModel,
  ShareCardPresetColors,
} from "../../lib/shareCard/types";

export function LeaderboardCardBody({
  viewModel,
  colors,
}: {
  viewModel: LeaderboardShareViewModel;
  colors: ShareCardPresetColors;
}) {
  return (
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
        <Text style={{ color: colors.primary, fontSize: 62, fontWeight: "900" }}>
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
          numberOfLines={2}
          style={{
            color: colors.ink,
            fontSize: 64,
            fontWeight: "900",
            lineHeight: 74,
          }}
        >
          vs {viewModel.opponentName}
        </Text>
        <Text
          style={{
            color: colors.accent,
            fontSize: 108,
            fontWeight: "900",
            lineHeight: 120,
            letterSpacing: -2,
            marginTop: 12,
          }}
        >
          {viewModel.recordLabel}
        </Text>
      </View>

      <View
        style={{
          borderRadius: 32,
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

function RecapSection({
  title,
  lines,
  colors,
}: {
  title: string;
  lines: string[];
  colors: ShareCardPresetColors;
}) {
  if (lines.length === 0) return null;
  return (
    <View
      style={{
        borderRadius: 24,
        backgroundColor: colors.courtLine,
        paddingHorizontal: 28,
        paddingVertical: 22,
        gap: 10,
      }}
    >
      <Text style={{ color: colors.accent, fontSize: 22, fontWeight: "800", letterSpacing: 1.5 }}>
        {title}
      </Text>
      {lines.map((line, idx) => (
        <Text
          key={`${title}-${idx}`}
          numberOfLines={1}
          style={{ color: colors.ink, fontSize: 28, fontWeight: "700" }}
        >
          {line}
        </Text>
      ))}
    </View>
  );
}

export function ClubRecapCardBody({
  viewModel,
  colors,
}: {
  viewModel: ClubRecapShareViewModel;
  colors: ShareCardPresetColors;
}) {
  const hasSections =
    viewModel.topWinners.length > 0 ||
    viewModel.ratingMovers.length > 0 ||
    viewModel.notableUpsets.length > 0;

  return (
    <View style={{ gap: 20 }}>
      <View>
        <Text numberOfLines={1} style={{ color: colors.ink, fontSize: 54, fontWeight: "900" }}>
          {viewModel.roomName}
        </Text>
        <Text style={{ color: colors.primary, fontSize: 28, fontWeight: "800", marginTop: 8 }}>
          {viewModel.matchCountLabel} · {viewModel.participantCountLabel}
        </Text>
      </View>

      <RecapSection
        title="TOP WINNERS"
        lines={viewModel.topWinners.map(
          (w) => `${w.name}${w.isGuest ? " (Guest)" : ""} · ${w.record}`,
        )}
        colors={colors}
      />
      <RecapSection
        title="RATING MOVERS"
        lines={viewModel.ratingMovers.map((m) => `${m.name} · ${m.deltaLabel}`)}
        colors={colors}
      />
      <RecapSection
        title="NOTABLE UPSETS"
        lines={viewModel.notableUpsets.map((u) => `${u.summary} (${u.gapLabel})`)}
        colors={colors}
      />

      {!hasSections ? (
        <RecapSection
          title="SESSION SUMMARY"
          lines={[`${viewModel.matchCountLabel} completed`]}
          colors={colors}
        />
      ) : null}
    </View>
  );
}
