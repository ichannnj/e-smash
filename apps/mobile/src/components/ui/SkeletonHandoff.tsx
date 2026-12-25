import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

export interface SkeletonHandoffProps {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function SkeletonHandoff({
  loading,
  skeleton,
  children,
  className = "",
}: SkeletonHandoffProps) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(loading ? 0 : 1);

  useEffect(() => {
    if (loading) {
      opacity.value = 0;
      return;
    }
    if (reduced) {
      opacity.value = 1;
      return;
    }
    opacity.value = withTiming(1, { duration: 200, easing: EASE_OUT });
  }, [loading, opacity, reduced]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (loading) {
    return <>{skeleton}</>;
  }

  return (
    <Animated.View style={contentStyle}>
      <View className={className}>{children}</View>
    </Animated.View>
  );
}
