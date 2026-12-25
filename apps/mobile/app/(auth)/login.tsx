import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthLoadingScreen, AuthRetryScreen } from "../../src/components/AuthGate";
import { DevQuickSwitch } from "../../src/components/auth/DevQuickSwitch";
import { LoginHero } from "../../src/components/auth/LoginHero";
import { AuthForm } from "../../src/components/auth/AuthForm";
import { useAuthStore } from "../../src/stores/authStore";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);

  if (status === "initializing" || status === "resolving") {
    return <AuthLoadingScreen />;
  }
  if (status === "unavailable") {
    return <AuthRetryScreen />;
  }
  if (status === "needsOnboarding") {
    return <Redirect href="/(auth)/onboarding" />;
  }
  if (status === "ready") {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-court-bg"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow"
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-1 lg:flex-row">
          <LoginHero topInset={insets.top} />

          <View className="flex-1 justify-center px-5 pb-8 pt-5 lg:px-12 lg:py-12">
            <View className="mx-auto w-full max-w-md">
              <AuthForm />

              <DevQuickSwitch />

              <Text className="mt-6 text-center text-[11.5px] text-court-subtle">
                Sign in to keep your queue, scores and rivalries in sync.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
