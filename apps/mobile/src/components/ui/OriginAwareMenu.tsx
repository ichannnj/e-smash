import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dimensions, Modal, Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useThemeColors } from "../../lib/theme";
import { useEscapeKey } from "../../lib/useEscapeKey";

export interface OriginAwareMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  onPress: () => void;
}

export interface OriginAwareMenuProps {
  triggerLabel: string;
  triggerAccessibilityLabel?: string;
  triggerIcon?: ReactNode;
  items: OriginAwareMenuItem[];
  footer?: ReactNode;
  disabled?: boolean;
}

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function OriginAwareMenu({
  triggerLabel,
  triggerAccessibilityLabel,
  triggerIcon,
  items,
  footer,
  disabled = false,
}: OriginAwareMenuProps) {
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.92);

  useEscapeKey(open, () => setOpen(false));

  useEffect(() => {
    if (!open) {
      opacity.value = 0;
      scale.value = 0.92;
      return;
    }
    if (reduced) {
      opacity.value = 1;
      scale.value = 1;
      return;
    }
    opacity.value = withTiming(1, { duration: 180, easing: EASE_OUT });
    scale.value = withTiming(1, { duration: 180, easing: EASE_OUT });
  }, [opacity, open, reduced, scale]);

  const handleOpen = () => {
    if (disabled) return;
    if (triggerRef.current && typeof triggerRef.current.measureInWindow === "function") {
      triggerRef.current.measureInWindow((x, y, width, height) => {
        setAnchor({ x, y, width, height });
        setOpen(true);
      });
    } else {
      setAnchor(null);
      setOpen(true);
    }
  };

  const menuStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  const windowWidth = Dimensions.get("window").width;
  const menuWidth = 224;
  const rightOffset = anchor
    ? Math.max(12, Math.min(windowWidth - menuWidth - 12, windowWidth - (anchor.x + anchor.width)))
    : 16;
  const topOffset = anchor ? anchor.y + anchor.height + 6 : 80;

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={triggerAccessibilityLabel ?? triggerLabel}
          accessibilityState={{ expanded: open, disabled }}
          disabled={disabled}
          onPress={handleOpen}
          className={`min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-1.5 rounded-xl border border-court-border bg-court-surface px-3 py-2 active:bg-court-surface-pressed ${
            disabled ? "opacity-50" : ""
          }`}
        >
          {triggerIcon}
          <Text className="text-xs font-bold text-court-ink">{triggerLabel}</Text>
        </Pressable>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <View className="flex-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss menu"
            onPress={() => setOpen(false)}
            className="absolute inset-0 bg-black/25"
          />

          <Animated.View
            style={[
              menuStyle,
              {
                position: "absolute",
                top: topOffset,
                right: rightOffset,
                width: menuWidth,
                shadowColor: "#000",
                shadowOpacity: 0.25,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 8 },
                elevation: 8,
              },
            ]}
            className="overflow-hidden rounded-2xl border border-court-border bg-court-surface p-1.5"
          >
            {items.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="menuitem"
                accessibilityState={{ disabled: Boolean(item.disabled) }}
                disabled={item.disabled}
                onPress={() => {
                  setOpen(false);
                  item.onPress();
                }}
                className={`min-h-[44px] flex-row items-center gap-2.5 rounded-xl px-3 py-2 active:bg-court-surface-pressed ${
                  item.disabled ? "opacity-50" : ""
                }`}
              >
                {item.icon}
                <Text
                  className="flex-1 text-xs font-semibold"
                  style={{ color: colors.ink }}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}

            {footer ? (
              <View className="mt-1 border-t border-court-border pt-1.5">{footer}</View>
            ) : null}
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}
