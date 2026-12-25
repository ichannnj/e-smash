import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Search, X } from "lucide-react-native";
import { useThemeColors } from "../../lib/theme";
import { useEscapeKey } from "../../lib/useEscapeKey";

export interface ExpandableSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function ExpandableSearchBar({
  value,
  onChangeText,
  placeholder = "Search player...",
  accessibilityLabel = "Search player",
}: ExpandableSearchBarProps) {
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);

  const hasText = value.length > 0;
  const expanded = focused || hasText;

  const focusScale = useSharedValue(1);
  const clearOpacity = useSharedValue(hasText ? 1 : 0);

  useEffect(() => {
    const targetScale = focused && !reduced ? 1.01 : 1;
    focusScale.value = reduced ? 1 : withTiming(targetScale, { duration: 180, easing: EASE_OUT });
  }, [focused, focusScale, reduced]);

  useEffect(() => {
    clearOpacity.value = reduced
      ? hasText
        ? 1
        : 0
      : withTiming(hasText ? 1 : 0, { duration: 150, easing: EASE_OUT });
  }, [clearOpacity, hasText, reduced]);

  useEscapeKey(expanded, () => {
    onChangeText("");
    inputRef.current?.blur();
    setFocused(false);
  });

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: focusScale.value }],
  }));

  const clearStyle = useAnimatedStyle(() => ({
    opacity: clearOpacity.value,
    transform: [{ scale: clearOpacity.value > 0.1 ? 1 : 0.9 }],
  }));

  return (
    <Animated.View
      style={containerStyle}
      className={`min-h-[44px] flex-row items-center gap-2 rounded-xl border bg-court-surface px-3.5 ${
        focused ? "border-court-primary" : "border-court-border"
      }`}
    >
      <Search size={16} color={focused ? colors.primary : colors.subtle} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.subtle}
        accessibilityLabel={accessibilityLabel}
        returnKeyType="search"
        className="min-h-[44px] flex-1 py-2 text-sm text-court-ink"
      />
      {hasText ? (
        <Animated.View style={clearStyle}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => onChangeText("")}
            className="min-h-[44px] min-w-[44px] -mr-2 items-center justify-center rounded-lg active:opacity-70"
          >
            <X size={16} color={colors.muted} />
          </Pressable>
        </Animated.View>
      ) : (
        <View className="w-2" />
      )}
    </Animated.View>
  );
}
