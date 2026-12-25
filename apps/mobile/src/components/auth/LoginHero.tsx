import { Text, View } from "react-native";
import { useThemeColors } from "../../lib/theme";
import { CourtWireframe, ShuttlecockLogo } from "../LoginArtwork";

export function LoginHero({ topInset }: { topInset: number }) {
  const colors = useThemeColors();
  return (
    <View
      className="relative overflow-hidden border-b border-court-border-green bg-court-surface-green px-6 pb-7 lg:w-[46%] lg:justify-center lg:border-b-0 lg:border-r lg:px-14 lg:py-12"
      style={{ paddingTop: Math.max(topInset, 16) + 22 }}
    >
      <View className="pointer-events-none absolute inset-0">
        <CourtWireframe stroke={colors.borderGreen} accentStroke={colors.border} />
      </View>

      <View className="mx-auto w-full max-w-md lg:max-w-lg">
        <Text className="text-[11px] font-semibold uppercase tracking-[0.22em] text-court-primary">
          The Badminton Clubhouse
        </Text>

        <View className="mt-5 lg:mt-8">
          <ShuttlecockLogo
            size={46}
            primaryColor={colors.isDark ? colors.accent : colors.primary}
            bandColor={colors.accent}
          />
        </View>

        <Text
          accessibilityRole="header"
          className="mt-3 text-[52px] font-black leading-none tracking-tight text-court-ink lg:text-[64px]"
        >
          ESmash
        </Text>

        <Text className="mt-2.5 text-[17px] font-medium leading-snug text-court-muted lg:mt-4 lg:text-[20px]">
          Queue Smarter. Score Live.{"\n"}Own the Court.
        </Text>
      </View>
    </View>
  );
}
