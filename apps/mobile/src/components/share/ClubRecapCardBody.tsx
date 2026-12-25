import { Text, View } from "react-native";
import type { ClubRecapShareViewModel, ShareCardPresetColors } from "../../lib/shareCard/types";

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
        borderWidth: 2,
        borderColor: colors.cardBorder,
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
