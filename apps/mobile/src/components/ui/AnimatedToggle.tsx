import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { hapticSelection } from "../../lib/haptics";
import { useThemeColors } from "../../lib/theme";

export interface AnimatedToggleProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  accessibilityHint?: string;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function AnimatedToggle({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
}: AnimatedToggleProps) {
  const reduced = useReducedMotion();
  const colors = useThemeColors();
  const translateX = useSharedValue(value ? 20 : 0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);

  useEffect(() => {
    const targetX = value ? 20 : 0;
    if (reduced) {
      translateX.value = targetX;
      scaleX.value = 1;
      scaleY.value = 1;
      return;
    }

    translateX.value = withTiming(targetX, { duration: 180, easing: EASE_OUT });
    scaleX.value = withSequence(
      withTiming(1.18, { duration: 90, easing: EASE_OUT }),
      withTiming(1, { duration: 90, easing: EASE_OUT }),
    );
    scaleY.value = withSequence(
      withTiming(0.88, { duration: 90, easing: EASE_OUT }),
      withTiming(1, { duration: 90, easing: EASE_OUT }),
    );
  }, [reduced, scaleX, scaleY, translateX, value]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
    ],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        if (disabled) return;
        void hapticSelection();
        onValueChange(!value);
      }}
      className={`min-h-[44px] min-w-[44px] items-center justify-center ${
        disabled ? "opacity-50" : ""
      }`}
    >
      <View
        className="h-7 w-12 justify-center rounded-full px-0.5"
        style={{
          backgroundColor: value ? colors.primary : colors.border,
        }}
      >
        <Animated.View
          style={[
            thumbStyle,
            {
              backgroundColor: value ? colors.onPrimary : colors.surface,
            },
          ]}
          className="h-6 w-6 rounded-full"
        />
      </View>
    </Pressable>
  );
}
