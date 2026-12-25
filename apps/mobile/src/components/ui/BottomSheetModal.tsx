import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { X } from "lucide-react-native";

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  eyebrow?: string;
  closeLabel?: string;
  contentContainerClassName?: string;
}

export function BottomSheetModal({
  visible,
  onClose,
  children,
  title,
  eyebrow,
  closeLabel = "Close",
  contentContainerClassName = "",
}: BottomSheetModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-black/80 md:justify-center md:px-4"
      >
        <View className="mx-auto max-h-[92%] w-full max-w-md overflow-hidden rounded-t-3xl border-t border-[#1E293B] bg-[#0F1623] md:max-w-lg md:rounded-3xl md:border">
          <View className="flex-row items-center justify-between gap-3 border-b border-[#1E293B] px-5 pb-3 pt-4 md:px-6">
            <View className="flex-1">
              {eyebrow ? (
                <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A3E635]">
                  {eyebrow}
                </Text>
              ) : null}
              {title ? (
                <Text className={`text-lg font-extrabold text-white ${eyebrow ? "mt-1" : ""}`}>
                  {title}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              onPress={onClose}
              hitSlop={8}
              className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl active:bg-[#1E293B]"
            >
              <X size={20} color="#94A3B8" />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            className="shrink"
            contentContainerClassName={`gap-4 px-5 pb-7 pt-4 md:px-6 md:pb-6 ${contentContainerClassName}`}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
