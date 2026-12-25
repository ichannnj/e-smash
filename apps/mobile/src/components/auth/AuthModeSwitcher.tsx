import { Pressable, Text, View } from "react-native";

export type AuthMode = "signin" | "signup" | "magic";

interface AuthModeSwitcherProps {
  mode: AuthMode;
  disabled: boolean;
  onChange: (next: AuthMode) => void;
}

export function AuthModeSwitcher({ mode, disabled, onChange }: AuthModeSwitcherProps) {
  return (
    <View className="mb-5 flex-row rounded-xl bg-court-surface p-1">
      {(
        [
          ["signin", "Sign in"],
          ["signup", "Create account"],
          ["magic", "Magic link"],
        ] as const
      ).map(([key, label]) => {
        const active = mode === key;
        return (
          <Pressable
            key={key}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled }}
            onPress={() => onChange(key)}
            className={`min-h-[44px] min-w-[44px] flex-1 justify-center rounded-lg active:opacity-80 ${
              active ? "bg-court-primary" : ""
            }`}
          >
            <Text
              className={`text-center text-xs font-semibold ${
                active ? "text-court-on-primary" : "text-court-muted"
              }`}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
