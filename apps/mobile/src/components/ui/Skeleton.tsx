import { useEffect } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

export interface SkeletonProps {
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function Skeleton({ className = "", style }: SkeletonProps) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 0.6 : 0.45);

  useEffect(() => {
    cancelAnimation(opacity);
    if (reduced) {
      opacity.value = 0.6;
      return;
    }
    opacity.value = 0.45;
    opacity.value = withRepeat(
      withTiming(0.9, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    return () => cancelAnimation(opacity);
  }, [opacity, reduced]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`rounded-lg bg-court-border ${className}`}
      style={[style, animatedStyle]}
    />
  );
}
