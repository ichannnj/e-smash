import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { CourtWireframe, ShuttlecockLogo } from "../LoginArtwork";

const THEME = {
  1: {
    label: "text-[#A3E635]",
    score: "text-[#A3E635]",
    card: "border-[#164438] bg-[#0B221B] active:bg-[#0D2A21]",
    divider: "border-[#164438]",
    serving: "bg-[#243B1B]",
    servingText: "text-[#A3E635]",
    spinner: "#A3E635",
  },
  2: {
    label: "text-[#38BDF8]",
    score: "text-white",
    card: "border-[#1E293B] bg-[#0F1623] active:bg-[#131D2E]",
    divider: "border-[#1E293B]",
    serving: "bg-[#0E2439]",
    servingText: "text-[#38BDF8]",
    spinner: "#38BDF8",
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
        <CourtWireframe />
      </View>
      <Text
        className={`self-start text-[10px] font-bold uppercase tracking-widest md:text-xs ${palette.label}`}
      >
        Team {team}
      </Text>
      <Text className="mt-1 self-start text-sm font-bold text-white md:text-lg" numberOfLines={1}>
        {teamName}
      </Text>
      <Text className={`my-6 text-7xl font-black md:my-8 md:text-8xl ${palette.score}`}>
        {score}
      </Text>
      <View className="mb-4 h-7 justify-center">
        {isServing ? (
          <View className={`flex-row items-center gap-1.5 rounded-lg px-3 py-1 ${palette.serving}`}>
            <ShuttlecockLogo size={12} />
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
            <ActivityIndicator size="small" color={palette.spinner} />
            <Text
              className={`text-xs font-bold uppercase tracking-widest md:text-sm ${palette.label}`}
            >
              Syncing...
            </Text>
          </>
        ) : (
          <Text
            className={`text-center text-[11px] font-bold uppercase tracking-widest md:text-sm ${palette.label}`}
          >
            {footerText}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
