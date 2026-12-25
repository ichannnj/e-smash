import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { usePendingAction } from "../../lib/actionLock";
import { hapticSelection } from "../../lib/haptics";
import { useThemeColors } from "../../lib/theme";

export interface PressableCardProps extends Omit<PressableProps, "children" | "style" | "onPress"> {
  children: ReactNode;
  className?: string;
  containerClassName?: string;
  style?: StyleProp<ViewStyle>;
  loading?: boolean;
  loadingText?: string;
  onPress?: () => void | Promise<unknown>;
  onError?: (error: unknown) => void;
}

export function PressableCard({
  children,
  className = "",
  containerClassName = "",
  style,
  loading = false,
  loadingText = "Entering...",
  disabled,
  onPress,
  onError,
  onPressIn,
  onPressOut,
  accessibilityLabel,
  accessibilityState,
  ...pressableProps
}: PressableCardProps) {
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const { isPending, run } = usePendingAction();
  const busy = loading || isPending("card");
  const isDisabled = Boolean(disabled || busy);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePressIn: PressableProps["onPressIn"] = (event) => {
    if (!reduced) {
      scale.value = withTiming(0.985, {
        duration: 120,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });
    }
    onPressIn?.(event);
  };

  const handlePressOut: PressableProps["onPressOut"] = (event) => {
    if (!reduced) {
      scale.value = withTiming(1, {
        duration: 120,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });
    }
    onPressOut?.(event);
  };

  const handlePress: PressableProps["onPress"] = () => {
    if (isDisabled || !onPress) return;
    void hapticSelection();
    void run("card", async () => {
      await onPress();
    }).catch((error) => {
      onError?.(error);
    });
  };

  return (
    <Animated.View className={containerClassName} style={[style, animatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ ...accessibilityState, disabled: isDisabled, busy }}
        disabled={isDisabled}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        className={`relative min-h-[44px] w-full active:border-court-primary ${className} ${
          isDisabled ? "opacity-60" : ""
        }`}
        {...pressableProps}
      >
        {children}
        {busy ? (
          <View className="absolute inset-0 flex-row items-center justify-center gap-2 rounded-2xl bg-court-bg/80">
            <ActivityIndicator size="small" color={colors.primary} />
            <Text className="text-xs font-semibold text-court-ink">{loadingText}</Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
