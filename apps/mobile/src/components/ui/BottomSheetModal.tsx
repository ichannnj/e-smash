import { useCallback, useEffect, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { hapticImpact } from "../../lib/haptics";
import { useThemeColors } from "../../lib/theme";
import { useEscapeKey } from "../../lib/useEscapeKey";

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  eyebrow?: string;
  closeLabel?: string;
  busy?: boolean;
  contentContainerClassName?: string;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

function rubberband(offset: number, limit: number): number {
  "worklet";
  if (offset >= 0) return offset;
  return -limit * (1 - 1 / (1 + Math.abs(offset) / limit));
}

export function BottomSheetModal({
  visible,
  onClose,
  children,
  title,
  eyebrow,
  closeLabel = "Close",
  busy = false,
  contentContainerClassName = "",
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const translateY = useSharedValue(0);

  const handleDismiss = useCallback(() => {
    if (busy) return;
    onClose();
  }, [busy, onClose]);

  useEffect(() => {
    if (visible) {
      translateY.value = 0;
    }
  }, [translateY, visible]);

  useEscapeKey(visible && !busy, handleDismiss);

  const triggerSnapBackHaptic = useCallback(() => {
    void hapticImpact();
  }, []);

  const panGesture = Gesture.Pan()
    .enabled(!reduced && !busy)
    .activeOffsetY(6)
    .onUpdate((event) => {
      translateY.value =
        event.translationY < 0 ? rubberband(event.translationY, 48) : event.translationY;
    })
    .onEnd((event) => {
      const projected = event.translationY + event.velocityY * 0.2;
      if (projected > 110 || event.translationY > 120) {
        translateY.value = withTiming(640, { duration: 220, easing: EASE_OUT }, (finished) => {
          if (finished) {
            runOnJS(handleDismiss)();
          }
        });
      } else {
        translateY.value = withSpring(0, { duration: 300, dampingRatio: 0.8 });
        runOnJS(triggerSnapBackHaptic)();
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.value, [0, 320], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? "fade" : "slide"}
      onRequestClose={handleDismiss}
      accessibilityViewIsModal
      statusBarTranslucent
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 justify-end md:justify-center md:px-4"
        >
          <Animated.View style={backdropStyle} className="absolute inset-0 bg-black/80">
            <Pressable
              testID="bottom-sheet-backdrop"
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              disabled={busy}
              onPress={handleDismiss}
              className="flex-1"
            />
          </Animated.View>

          <Animated.View
            style={sheetStyle}
            className="mx-auto max-h-[92%] w-full max-w-md overflow-hidden rounded-t-3xl border-t border-court-border bg-court-surface md:max-w-lg md:rounded-3xl md:border"
          >
            <GestureDetector gesture={panGesture}>
              <View>
                <View className="items-center pt-2.5 md:hidden">
                  <View
                    testID="bottom-sheet-drag-handle"
                    className="h-1 w-10 rounded-full bg-court-border"
                  />
                </View>

                <View className="flex-row items-center justify-between gap-3 border-b border-court-border px-5 pb-3 pt-2.5 md:px-6 md:pt-4">
                  <View className="flex-1">
                    {eyebrow ? (
                      <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-court-accent">
                        {eyebrow}
                      </Text>
                    ) : null}
                    {title ? (
                      <Text
                        accessibilityRole="header"
                        className={`text-lg font-extrabold text-court-ink ${eyebrow ? "mt-1" : ""}`}
                      >
                        {title}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={closeLabel}
                    onPress={onClose}
                    hitSlop={8}
                    className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl active:bg-court-border"
                  >
                    <X size={20} color={colors.muted} />
                  </Pressable>
                </View>
              </View>
            </GestureDetector>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              className="shrink"
              contentContainerClassName={`gap-4 px-5 pt-4 md:px-6 ${contentContainerClassName}`}
              contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 12, 28) }}
            >
              {children}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
