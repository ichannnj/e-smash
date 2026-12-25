import { useEffect } from "react";
import { Text, View, useColorScheme } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { resolveThemePreference } from "../lib/themePalettes";
import { useThemeStore } from "../stores/themeStore";
import { ShuttlecockLogo } from "./LoginArtwork";

export interface BootScreenProps {
  label?: string;
}

const LIGHT_PALETTE = {
  bg: "#F4F8F6",
  emblemBg: "#E6F4EF",
  emblemBorder: "#B7DFD1",
  ink: "#0B1D17",
  muted: "#445E56",
  shuttlePrimary: "#047857",
  shuttleBand: "#4D7C0F",
} as const;

const DARK_PALETTE = {
  bg: "#080E12",
  emblemBg: "#0E221D",
  emblemBorder: "#1A3D33",
  ink: "#F4FAF7",
  muted: "#95ACA6",
  shuttlePrimary: "#A3E635",
  shuttleBand: "#84CC16",
} as const;

export function BootScreen({ label = "Checking your session..." }: BootScreenProps) {
  const colorScheme = useColorScheme();
  const preference = useThemeStore((s) => s.preference);
  const isLight = resolveThemePreference(preference, colorScheme) === "light";
  const palette = isLight ? LIGHT_PALETTE : DARK_PALETTE;
  const reducedMotion = useReducedMotion();

  const scale = useSharedValue(1);
  const opacity = useSharedValue(reducedMotion ? 1 : 0.9);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = 1;
      opacity.value = 1;
      return;
    }

    scale.value = withRepeat(
      withSequence(
        withTiming(1.045, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.86, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [opacity, reducedMotion, scale]);

  const animatedEmblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <View
      testID="boot-screen"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      className="flex-1 items-center justify-center px-6"
      style={{ backgroundColor: palette.bg }}
    >
      <Animated.View
        style={[
          animatedEmblemStyle,
          {
            backgroundColor: palette.emblemBg,
            borderColor: palette.emblemBorder,
          },
        ]}
        className="h-24 w-24 items-center justify-center rounded-full border"
      >
        <ShuttlecockLogo
          size={56}
          primaryColor={palette.shuttlePrimary}
          bandColor={palette.shuttleBand}
        />
      </Animated.View>

      <Text
        accessibilityRole="header"
        className="mt-5 text-4xl font-black tracking-tight"
        style={{ color: palette.ink }}
      >
        ESmash
      </Text>

      <Text className="mt-2 text-center text-sm font-medium" style={{ color: palette.muted }}>
        {label}
      </Text>
    </View>
  );
}
