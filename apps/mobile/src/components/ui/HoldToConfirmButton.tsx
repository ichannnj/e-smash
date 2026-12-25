import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View, type PressableProps } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { hapticMediumImpact, hapticSuccess } from "../../lib/haptics";
import { useThemeColors } from "../../lib/theme";

export type HoldToConfirmVariant = "destructive" | "primary" | "secondary";
export type HoldToConfirmSize = "sm" | "md" | "lg";

export interface HoldToConfirmButtonProps extends Omit<
  PressableProps,
  "children" | "onPress" | "onPressIn" | "onPressOut"
> {
  label: string;
  holdLabel?: string;
  onConfirm: () => void;
  holdDurationMs?: number;
  variant?: HoldToConfirmVariant;
  size?: HoldToConfirmSize;
  loading?: boolean;
  loadingText?: string;
  className?: string;
}

const SIZES: Record<HoldToConfirmSize, string> = {
  sm: "px-3 py-2",
  md: "px-4 py-2.5",
  lg: "px-5 py-3.5",
};

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function HoldToConfirmButton({
  label,
  holdLabel,
  onConfirm,
  holdDurationMs = 900,
  variant = "destructive",
  size = "md",
  loading = false,
  loadingText,
  disabled = false,
  className = "",
  accessibilityLabel,
  accessibilityHint,
  ...pressableProps
}: HoldToConfirmButtonProps) {
  const reduced = useReducedMotion();
  const colors = useThemeColors();
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const [holding, setHolding] = useState(false);
  const [armed, setArmed] = useState(false);
  const committedRef = useRef(false);
  const armResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDisabled = Boolean(disabled || loading);

  useEffect(() => {
    return () => {
      if (armResetTimerRef.current) {
        clearTimeout(armResetTimerRef.current);
      }
      cancelAnimation(progress);
      cancelAnimation(scale);
    };
  }, [progress, scale]);

  const commitConfirm = useCallback(() => {
    if (committedRef.current || isDisabled) return;
    committedRef.current = true;
    setHolding(false);
    setArmed(false);
    progress.value = 0;
    scale.value = 1;
    void hapticSuccess();
    onConfirm();
  }, [isDisabled, onConfirm, progress, scale]);

  const handlePressIn = useCallback(() => {
    if (isDisabled || reduced) return;
    committedRef.current = false;
    setHolding(true);
    void hapticMediumImpact();
    scale.value = withTiming(0.97, { duration: 120, easing: EASE_OUT });
    progress.value = 0;
    progress.value = withTiming(
      1,
      { duration: holdDurationMs, easing: Easing.linear },
      (finished) => {
        if (finished) {
          runOnJS(commitConfirm)();
        }
      },
    );
  }, [commitConfirm, holdDurationMs, isDisabled, progress, reduced, scale]);

  const handlePressOut = useCallback(() => {
    if (reduced) return;
    setHolding(false);
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 150, easing: EASE_OUT });
    scale.value = withTiming(1, { duration: 120, easing: EASE_OUT });
  }, [progress, reduced, scale]);

  // Accessible fallback for Reduce Motion: tap once to arm, tap again within 3s to confirm.
  const handleReducedPress = useCallback(() => {
    if (!reduced || isDisabled) return;
    if (!armed) {
      setArmed(true);
      void hapticMediumImpact();
      if (armResetTimerRef.current) clearTimeout(armResetTimerRef.current);
      armResetTimerRef.current = setTimeout(() => setArmed(false), 3000);
      return;
    }
    if (armResetTimerRef.current) clearTimeout(armResetTimerRef.current);
    committedRef.current = false;
    commitConfirm();
  }, [armed, commitConfirm, isDisabled, reduced]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.min(100, Math.max(0, progress.value * 100))}%`,
  }));

  const variantClasses =
    variant === "destructive"
      ? "border border-court-danger-border bg-court-danger-surface"
      : variant === "primary"
        ? "bg-court-cta"
        : "border border-court-border bg-court-surface";

  const fillColor =
    variant === "destructive"
      ? colors.danger
      : variant === "primary"
        ? colors.ctaPressed
        : colors.primary;

  const textClass =
    variant === "destructive"
      ? "text-court-danger"
      : variant === "primary"
        ? "text-court-on-cta"
        : "text-court-ink";

  const spinnerColor =
    variant === "destructive" ? colors.danger : variant === "primary" ? colors.onCta : colors.ink;

  const displayText = loading
    ? (loadingText ?? label)
    : armed
      ? "Tap again to confirm"
      : holding && holdLabel
        ? holdLabel
        : label;

  return (
    <Animated.View style={containerStyle} className={className}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={
          accessibilityHint ??
          (reduced ? "Double tap to arm, then tap again to confirm" : "Press and hold to confirm")
        }
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={reduced ? handleReducedPress : undefined}
        className={`relative min-h-[44px] min-w-[44px] items-center justify-center overflow-hidden rounded-xl ${SIZES[size]} ${variantClasses} ${
          isDisabled ? "opacity-50" : ""
        }`}
        {...pressableProps}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            fillStyle,
            {
              backgroundColor: fillColor,
              opacity: variant === "destructive" ? 0.25 : 0.3,
            },
          ]}
          className="absolute bottom-0 left-0 top-0"
        />
        <View className="flex-row items-center justify-center gap-2">
          {loading ? <ActivityIndicator size="small" color={spinnerColor} /> : null}
          <Text className={`text-sm font-bold ${textClass}`}>{displayText}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}
