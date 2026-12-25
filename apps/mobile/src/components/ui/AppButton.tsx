import { useEffect, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Check } from "lucide-react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { hapticImpact } from "../../lib/haptics";
import { useThemeColors, type CourtThemeColors } from "../../lib/theme";
import { MagneticWrapper } from "./MagneticWrapper";

export type AppButtonVariant = "primary" | "secondary" | "destructive" | "ghost" | "outline";
export type AppButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<
  AppButtonVariant,
  { button: string; text: string; spinner: (colors: CourtThemeColors) => string }
> = {
  primary: {
    button: "bg-court-cta active:bg-court-cta-pressed",
    text: "text-court-on-cta",
    spinner: (colors) => colors.onCta,
  },
  secondary: {
    button: "border border-court-border bg-court-surface active:bg-court-surface-pressed",
    text: "text-court-ink",
    spinner: (colors) => colors.ink,
  },
  destructive: {
    button:
      "border border-court-danger-border bg-court-danger-surface active:bg-court-danger-surface",
    text: "text-court-danger",
    spinner: (colors) => colors.danger,
  },
  ghost: {
    button: "bg-transparent active:bg-court-surface",
    text: "text-court-ink",
    spinner: (colors) => colors.ink,
  },
  outline: {
    button: "border border-court-border bg-transparent active:bg-court-surface",
    text: "text-court-ink",
    spinner: (colors) => colors.ink,
  },
};

const SIZES: Record<AppButtonSize, string> = {
  sm: "px-3 py-2",
  md: "px-4 py-2.5",
  lg: "px-5 py-3.5",
};

export const appButtonTextClass: Record<AppButtonVariant, string> = {
  primary: VARIANTS.primary.text,
  secondary: VARIANTS.secondary.text,
  destructive: VARIANTS.destructive.text,
  ghost: VARIANTS.ghost.text,
  outline: VARIANTS.outline.text,
};

export interface AppButtonProps extends Omit<PressableProps, "children" | "style"> {
  children: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  loading?: boolean;
  loadingText?: string;
  success?: boolean;
  successText?: string;
}

export function AppButton({
  children,
  className = "",
  style,
  variant = "primary",
  size = "md",
  loading = false,
  loadingText,
  success = false,
  successText,
  disabled,
  onPressIn,
  onPressOut,
  accessibilityLabel,
  accessibilityState,
  ...pressableProps
}: AppButtonProps) {
  const reduced = useReducedMotion();
  const colors = useThemeColors();
  const scale = useSharedValue(1);
  const progressOpacity = useSharedValue(loading || success ? 1 : 0);
  const palette = VARIANTS[variant];
  const isBusy = Boolean(loading || success);
  const isDisabled = Boolean(disabled || isBusy);

  useEffect(() => {
    const target = isBusy ? 1 : 0;
    progressOpacity.value = reduced
      ? target
      : withTiming(target, { duration: 150, easing: Easing.bezier(0.23, 1, 0.32, 1) });
  }, [isBusy, progressOpacity, reduced]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const idleStyle = useAnimatedStyle(() => ({ opacity: 1 - progressOpacity.value }));
  const busyStyle = useAnimatedStyle(() => ({ opacity: progressOpacity.value }));

  const handlePressIn: PressableProps["onPressIn"] = (event) => {
    if (!reduced) {
      scale.value = withTiming(0.97, {
        duration: 120,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      });
    }
    void hapticImpact();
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

  const label =
    accessibilityLabel ??
    (typeof children === "string" || typeof children === "number" ? String(children) : undefined);

  const buttonNode = (
    <Animated.View className={className} style={[style, animatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ ...accessibilityState, disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-xl ${
          SIZES[size]
        } ${palette.button} ${isDisabled ? "opacity-50" : ""}`}
        {...pressableProps}
      >
        <View className="relative flex-row items-center justify-center">
          <Animated.View
            style={idleStyle}
            accessibilityElementsHidden={isBusy}
            importantForAccessibility={isBusy ? "no-hide-descendants" : "auto"}
            className="flex-row items-center justify-center gap-2"
          >
            {typeof children === "string" || typeof children === "number" ? (
              <Text className={`text-sm font-bold ${palette.text}`}>{children}</Text>
            ) : (
              children
            )}
          </Animated.View>
          {isBusy ? (
            <Animated.View
              style={busyStyle}
              className="absolute inset-0 flex-row items-center justify-center gap-2"
            >
              {success ? (
                <>
                  <Check size={16} color={palette.spinner(colors)} />
                  {successText ? (
                    <Text className={`text-sm font-bold ${palette.text}`}>{successText}</Text>
                  ) : null}
                </>
              ) : (
                <>
                  <ActivityIndicator size="small" color={palette.spinner(colors)} />
                  {loadingText ? (
                    <Text className={`text-sm font-bold ${palette.text}`}>{loadingText}</Text>
                  ) : null}
                </>
              )}
            </Animated.View>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );

  if (variant === "primary" && !isDisabled) {
    return <MagneticWrapper>{buttonNode}</MagneticWrapper>;
  }

  return buttonNode;
}
