import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";
import type * as ExpoNotifications from "expo-notifications";
import type { DevicePushTokenView, PushPlatform } from "@esmash/shared";
import { apiFetch } from "./api";
import { ENV } from "./env";

declare const require: (id: string) => unknown;

type NotificationsModule = typeof ExpoNotifications;

interface ConstantsLike {
  executionEnvironment?: string;
  appOwnership?: string | null;
  easConfig?: { projectId?: string | null } | null;
  expoConfig?: { extra?: { eas?: { projectId?: string } } } | null;
}

let notificationsModule: NotificationsModule | null = null;
let currentToken: string | null = null;
let syncInFlight: Promise<string | null> | null = null;

function loadNativeNotifications(): NotificationsModule | null {
  if (Platform.OS === "web") return null;
  if (notificationsModule) return notificationsModule;
  try {
    notificationsModule = require("expo-notifications") as NotificationsModule;
  } catch {
    notificationsModule = null;
  }
  return notificationsModule;
}

/** Remote push requires a native EAS development/production build, not Expo Go or Web. */
export function isNativePushSupported(): boolean {
  if (Platform.OS === "web") return false;
  const constants = Constants as unknown as ConstantsLike;
  if (constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  if (constants.appOwnership === "expo") return false;
  return true;
}

export function getExpoProjectId(): string | null {
  const constants = Constants as unknown as ConstantsLike;
  const projectId =
    constants.easConfig?.projectId ??
    constants.expoConfig?.extra?.eas?.projectId ??
    ENV.EAS_PROJECT_ID;
  return projectId?.trim() ? projectId.trim() : null;
}

function platformName(): PushPlatform {
  return Platform.OS === "ios" ? "IOS" : "ANDROID";
}

/** Requests permission if needed, obtains the Expo push token, and syncs it to the API. */
export async function syncExpoPushToken(): Promise<string | null> {
  if (!isNativePushSupported()) return null;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const Notifications = loadNativeNotifications();
    if (!Notifications) return null;
    try {
      let permissions = await Notifications.getPermissionsAsync();
      if (permissions.status !== "granted") {
        if (permissions.canAskAgain === false) return null;
        permissions = await Notifications.requestPermissionsAsync();
      }
      if (permissions.status !== "granted") return null;

      const projectId = getExpoProjectId();
      if (!projectId) return null;

      const result = await Notifications.getExpoPushTokenAsync({ projectId });
      const token = result.data;
      if (!token) return null;

      await apiFetch<DevicePushTokenView>("/auth/push-tokens", {
        method: "POST",
        body: JSON.stringify({ token, platform: platformName() }),
      });
      currentToken = token;
      return token;
    } catch {
      // Expo Go, missing credentials, or offline devices must never break the app.
      return null;
    }
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

export async function unregisterExpoPushToken(): Promise<void> {
  const token = currentToken;
  if (!token) return;
  currentToken = null;
  try {
    await apiFetch("/auth/push-tokens", {
      method: "DELETE",
      body: JSON.stringify({ token }),
    });
  } catch {
    // Best-effort cleanup; the token is reassigned on the next login anyway.
  }
}

export function resetPushTokenState(): void {
  currentToken = null;
  syncInFlight = null;
}
