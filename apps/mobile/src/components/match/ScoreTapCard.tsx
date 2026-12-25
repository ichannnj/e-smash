import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useThemeColors } from "../../lib/theme";
import { CourtWireframe, ShuttlecockLogo } from "../LoginArtwork";

const THEME = {
  1: {
    label: "text-court-accent",
    score: "text-court-accent",
    card: "border-court-border-green bg-court-surface-green active:bg-court-surface-green",
    divider: "border-court-border-green",
    serving: "bg-court-surface-accent",
    servingText: "text-court-accent",
  },
  2: {
    label: "text-court-info",
    score: "text-court-ink",
    card: "border-court-border bg-court-surface active:bg-court-surface-pressed",
    divider: "border-court-border",
    serving: "bg-court-surface-info",
    servingText: "text-court-info",
  },
} as const;

export interface ScoreTapCardProps {
  team: 1 | 2;
  teamName: string;
  score: number;
  isServing: boolean;
  isReadOnly: boolean;
  isLoading: boolean;
  disabled: boolean;
  onScore: () => void;
}

export function ScoreTapCard({
  team,
  teamName,
  score,
  isServing,
  isReadOnly,
  isLoading,
  disabled,
  onScore,
}: ScoreTapCardProps) {
  const colors = useThemeColors();
  const palette = THEME[team];
  const footerText = isReadOnly ? "Read-only · Claim umpire to score" : "+1 Point";
  const accessibilityLabel = isReadOnly
    ? `Team ${team} ${teamName}, ${score} points. Spectator read-only.`
    : `Add one point to Team ${team} ${teamName}`;

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy: isLoading }}
      onPress={onScore}
      className={`relative flex-1 items-center overflow-hidden rounded-2xl border px-3 py-6 md:px-6 md:py-10 disabled:opacity-70 ${palette.card}`}
    >
      <View className="pointer-events-none absolute inset-x-0 top-14 items-center opacity-40">
        <CourtWireframe stroke={colors.borderGreen} accentStroke={colors.border} />
      </View>
      <Text
        className={`self-start text-[10px] font-bold uppercase tracking-widest md:text-xs ${palette.label}`}
      >
        Team {team}
      </Text>
      <Text
        className="mt-1 self-start text-sm font-bold text-court-ink md:text-lg"
        numberOfLines={2}
      >
        {teamName}
      </Text>
      <Text
        accessibilityLiveRegion="polite"
        numberOfLines={1}
        adjustsFontSizeToFit
        className={`my-5 text-6xl font-black tabular-nums sm:my-6 sm:text-7xl md:my-8 md:text-8xl ${palette.score}`}
      >
        {score}
      </Text>
      <View className="mb-4 min-h-[28px] justify-center">
        {isServing ? (
          <View className={`flex-row items-center gap-1.5 rounded-lg px-3 py-1 ${palette.serving}`}>
            <ShuttlecockLogo
              size={12}
              primaryColor={colors.isDark ? colors.accent : colors.primary}
              bandColor={colors.accent}
            />
            <Text
              className={`text-[10px] font-bold uppercase tracking-widest ${palette.servingText}`}
            >
              Serving
            </Text>
          </View>
        ) : null}
      </View>
      <View
        className={`min-h-[44px] w-full flex-row items-center justify-center gap-1.5 border-t pt-3.5 ${palette.divider}`}
      >
        {isLoading ? (
          <>
            <ActivityIndicator size="small" color={team === 1 ? colors.accent : colors.info} />
            <Text
              className={`text-xs font-bold uppercase tracking-widest md:text-sm ${palette.label}`}
            >
              Syncing...
            </Text>
          </>
        ) : (
          <Text
            className={`text-center text-[11px] font-bold uppercase tracking-wider md:text-sm md:tracking-widest ${palette.label}`}
          >
            {footerText}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
