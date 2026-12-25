import { Platform } from "react-native";
import type * as ExpoNotifications from "expo-notifications";
import { notificationRouteFromData } from "./notificationRoute";

declare const require: (id: string) => unknown;

type NotificationsModule = typeof ExpoNotifications;
type WebPermission = "granted" | "denied" | "default" | "unsupported";

interface WebNotificationOptions {
  body?: string;
  tag?: string;
  data?: Record<string, unknown>;
}

interface WebNotificationConstructor {
  permission: WebPermission;
  requestPermission(): Promise<WebPermission>;
  new (title: string, options?: WebNotificationOptions): unknown;
}

interface WebNotificationGlobals {
  Notification?: WebNotificationConstructor;
  document?: { title: string; visibilityState?: string };
}

const CHANNEL_ID = "court-call";
const COURT_CALL_CATEGORY = "COURT_CALL";

let notificationsModule: NotificationsModule | null = null;
let nativeConfigured = false;
let responseSubscription: { remove(): void } | null = null;
let savedDocumentTitle: string | null = null;
let lockInActionHandler: ((matchId: string) => void) | null = null;
let notificationOpenHandler: ((route: string) => void) | null = null;
let lastHandledResponseKey: string | null = null;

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

function webGlobals(): WebNotificationGlobals {
  return globalThis as unknown as WebNotificationGlobals;
}

export interface AlertNotificationPayload {
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  categoryIdentifier?: string;
}

export async function setupNativeNotifications(
  onLockInAction?: (matchId: string) => void,
  onNotificationOpen?: (route: string) => void,
): Promise<void> {
  const Notifications = loadNativeNotifications();
  if (!Notifications || nativeConfigured) return;
  nativeConfigured = true;
  lockInActionHandler = onLockInAction ?? null;
  notificationOpenHandler = onNotificationOpen ?? null;

  try {
    const behavior = {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    } as unknown as ExpoNotifications.NotificationBehavior;
    Notifications.setNotificationHandler({
      handleNotification: async () => behavior,
    });
  } catch {
    // Foreground handler is optional outside native builds.
  }

  if (Platform.OS === "android") {
    try {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Court Calls",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        sound: "default",
      });
    } catch {
      // Channel setup may be unavailable in Expo Go.
    }
  }

  try {
    await Notifications.setNotificationCategoryAsync(COURT_CALL_CATEGORY, [
      {
        identifier: "LOCK_IN",
        buttonTitle: "Lock In",
        options: { opensAppToForeground: true },
      },
    ]);
  } catch {
    // Category actions are only supported on native notification surfaces.
  }

  try {
    const permissions = await Notifications.getPermissionsAsync();
    if (permissions.status !== "granted") {
      await Notifications.requestPermissionsAsync();
    }
  } catch {
    // Permission denial is handled silently; in-app alerts still work.
  }

  try {
    responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response);
    });
  } catch {
    // Response listeners are unavailable on web.
  }

  try {
    const lastResponse = await Notifications.getLastNotificationResponseAsync?.();
    if (lastResponse) {
      handleNotificationResponse(lastResponse);
      await Notifications.clearLastNotificationResponseAsync?.();
    }
  } catch {
    // Cold-start response lookup is best-effort.
  }
}

function handleNotificationResponse(response: ExpoNotifications.NotificationResponse): void {
  const request = response.notification.request;
  const responseKey = `${request.identifier}:${response.actionIdentifier}`;
  if (responseKey === lastHandledResponseKey) return;
  lastHandledResponseKey = responseKey;

  const data = (request.content.data ?? {}) as Record<string, unknown>;
  const matchId = typeof data.matchId === "string" ? data.matchId : undefined;
  if (response.actionIdentifier === "LOCK_IN" && matchId) {
    lockInActionHandler?.(matchId);
  }
  const route = notificationRouteFromData(data);
  if (route) {
    notificationOpenHandler?.(route);
  }
}

export function teardownNativeNotifications(): void {
  responseSubscription?.remove();
  responseSubscription = null;
  nativeConfigured = false;
  lockInActionHandler = null;
  notificationOpenHandler = null;
  lastHandledResponseKey = null;
}

export async function scheduleNativeNotification(payload: AlertNotificationPayload): Promise<void> {
  const Notifications = loadNativeNotifications();
  if (!Notifications) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: payload.title,
        body: payload.body,
        data: payload.data,
        sound: true,
        categoryIdentifier: payload.categoryIdentifier,
      },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL_ID } : null,
    });
  } catch {
    // Local notifications are best-effort and can be denied by the OS.
  }
}

export async function requestWebNotificationPermission(): Promise<WebPermission> {
  if (Platform.OS !== "web") return "unsupported";
  const NotificationCtor = webGlobals().Notification;
  if (!NotificationCtor) return "unsupported";
  if (NotificationCtor.permission === "granted") return "granted";
  if (NotificationCtor.permission === "denied") return "denied";
  try {
    const permission = await NotificationCtor.requestPermission();
    return permission;
  } catch {
    return "denied";
  }
}

export function getWebNotificationPermission(): WebPermission {
  if (Platform.OS !== "web") return "unsupported";
  const NotificationCtor = webGlobals().Notification;
  if (!NotificationCtor) return "unsupported";
  return NotificationCtor.permission;
}

function fallbackToDocumentTitle(title: string): void {
  const document = webGlobals().document;
  if (!document) return;
  if (savedDocumentTitle === null) savedDocumentTitle = document.title;
  document.title = `🔔 ${title} — ESmash`;
}

export function restoreWebDocumentTitle(): void {
  if (Platform.OS !== "web" || savedDocumentTitle === null) return;
  const document = webGlobals().document;
  if (document) document.title = savedDocumentTitle;
  savedDocumentTitle = null;
}

export function showWebNotification(payload: AlertNotificationPayload): void {
  if (Platform.OS !== "web") return;
  const NotificationCtor = webGlobals().Notification;
  if (NotificationCtor && NotificationCtor.permission === "granted") {
    try {
      new NotificationCtor(payload.title, {
        body: payload.body,
        tag: String(payload.data?.matchId ?? payload.title),
        data: payload.data,
      });
      return;
    } catch {
      // Fall through to the document title fallback.
    }
  }
  fallbackToDocumentTitle(payload.title);
}
