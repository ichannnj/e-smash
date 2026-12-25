import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { hapticSelection } from "../../lib/haptics";

export interface SegmentedPillOption<T extends string> {
  value: T;
  label: string;
  accessibilityLabel?: string;
}

export interface SegmentedPillTabsProps<T extends string> {
  options: readonly SegmentedPillOption<T>[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  className?: string;
  pillClassName?: string;
  activeTextClassName?: string;
  inactiveTextClassName?: string;
  accessibilityLabel?: string;
  accessibilityRole?: "tablist" | "radiogroup";
}

interface TabLayout {
  x: number;
  width: number;
}

const GLIDE_EASING = Easing.bezier(0.77, 0, 0.175, 1);

export function SegmentedPillTabs<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  className = "flex-row rounded-xl bg-court-surface p-1",
  pillClassName = "rounded-lg bg-court-primary",
  activeTextClassName = "text-court-on-primary",
  inactiveTextClassName = "text-court-muted",
  accessibilityLabel,
  accessibilityRole = "tablist",
}: SegmentedPillTabsProps<T>) {
  const reduced = useReducedMotion();
  const layoutsRef = useRef<Partial<Record<T, TabLayout>>>({});
  const [measuredCount, setMeasuredCount] = useState(0);
  const pillX = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const hasInitialLayout = useRef(false);

  const syncPill = useCallback(
    (targetValue: T, animate: boolean) => {
      const target = layoutsRef.current[targetValue];
      if (!target || target.width <= 0) return;

      if (!animate || reduced || !hasInitialLayout.current) {
        pillX.value = target.x;
        pillWidth.value = target.width;
        hasInitialLayout.current = true;
        return;
      }

      pillX.value = withTiming(target.x, { duration: 250, easing: GLIDE_EASING });
      pillWidth.value = withTiming(target.width, { duration: 250, easing: GLIDE_EASING });
    },
    [pillWidth, pillX, reduced],
  );

  useEffect(() => {
    syncPill(value, true);
  }, [value, measuredCount, syncPill]);

  const handleTabLayout = (key: T) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    const prev = layoutsRef.current[key];
    if (prev && prev.x === x && prev.width === width) return;
    layoutsRef.current[key] = { x, width };
    setMeasuredCount((c) => c + 1);
  };

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: pillWidth.value,
    opacity: pillWidth.value > 0 ? 1 : 0,
  }));

  const itemRole = accessibilityRole === "radiogroup" ? "radio" : "tab";

  return (
    <View
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      className={`relative ${className}`}
    >
      <Animated.View
        pointerEvents="none"
        style={pillAnimatedStyle}
        className={`absolute bottom-1 top-1 ${pillClassName}`}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            disabled={disabled}
            onLayout={handleTabLayout(option.value)}
            accessibilityRole={itemRole}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={{ selected: active, disabled }}
            onPress={() => {
              if (disabled || active) return;
              void hapticSelection();
              onChange(option.value);
            }}
            className="min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-lg px-2 py-2 active:opacity-80"
          >
            <Text
              numberOfLines={1}
              className={`text-center text-xs font-bold ${
                active ? activeTextClassName : inactiveTextClassName
              }`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
