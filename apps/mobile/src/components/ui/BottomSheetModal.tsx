import { useCallback, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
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
  const handleDismiss = useCallback(() => {
    if (busy) return;
    onClose();
  }, [busy, onClose]);

  useEscapeKey(visible && !busy, handleDismiss);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleDismiss}
      accessibilityViewIsModal
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end md:justify-center md:px-4"
      >
        <Pressable
          testID="bottom-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          disabled={busy}
          onPress={handleDismiss}
          className="absolute inset-0 bg-black/80"
        />

        <View className="mx-auto max-h-[92%] w-full max-w-md overflow-hidden rounded-t-3xl border-t border-court-border bg-court-surface md:max-w-lg md:rounded-3xl md:border">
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

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            className="shrink"
            contentContainerClassName={`gap-4 px-5 pt-4 md:px-6 ${contentContainerClassName}`}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 12, 28) }}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
