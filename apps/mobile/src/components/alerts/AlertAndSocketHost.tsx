import { useEffect } from "react";
import { AppState } from "react-native";
import { useRouter } from "expo-router";
import type { RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../../lib/api";
import {
  consumePendingNotificationRoute,
  reconcileSnapshotAlerts,
  restoreAlertTitle,
  setupAlertInfrastructure,
} from "../../lib/alertService";
import { syncExpoPushToken } from "../../lib/pushNotifications";
import { connectRoomSocket, disconnectRoomSocket } from "../../sockets/roomSocket";
import { useAlertStore } from "../../stores/alertStore";
import { useAuthStore } from "../../stores/authStore";
import { useRoomStore } from "../../stores/roomStore";

/**
 * Root-level host that keeps the active-room socket and alert infrastructure
 * alive across screens, reconciles snapshots, and cleans up on leave/end/sign-out.
 */
export function AlertAndSocketHost() {
  const router = useRouter();
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const activeRoomId = useRoomStore((state) => state.activeRoomId);
  const snapshot = useRoomStore((state) => state.snapshot);

  useEffect(
    () =>
      setupAlertInfrastructure((route) => {
        if (useAuthStore.getState().status !== "ready") return false;
        router.push(route as never);
        return true;
      }),
    [router],
  );

  useEffect(() => {
    if (status !== "ready") return;
    const route = consumePendingNotificationRoute();
    if (route) router.push(route as never);
  }, [status, router]);

  useEffect(() => {
    if (status !== "ready" || !userId) return;
    void syncExpoPushToken();
  }, [status, userId]);

  useEffect(() => {
    const alertStore = useAlertStore.getState();
    alertStore.setCurrentUserId(status === "ready" ? userId : null);
    if (status === "signedOut") {
      alertStore.resetAlerts();
      useRoomStore.getState().clearRoom();
      disconnectRoomSocket();
    }
  }, [status, userId]);

  useEffect(() => {
    if (!activeRoomId) {
      disconnectRoomSocket();
      return;
    }
    if (status === "ready") {
      connectRoomSocket(activeRoomId);
    }
  }, [activeRoomId, status]);

  useEffect(() => {
    if (!snapshot) return;
    reconcileSnapshotAlerts(snapshot);
    if (activeRoomId && snapshot.id === activeRoomId && snapshot.status === "ENDED") {
      useRoomStore.getState().setActiveRoom(null);
      disconnectRoomSocket();
    }
  }, [snapshot, activeRoomId]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      restoreAlertTitle();
      if (useAuthStore.getState().status === "ready") {
        void syncExpoPushToken();
      }
      const roomId = useRoomStore.getState().activeRoomId;
      if (!roomId) return;
      void apiFetch<RoomSnapshot>(`/rooms/${roomId}`)
        .then((fresh) => useRoomStore.getState().setSnapshot(fresh))
        .catch(() => undefined);
    });
    return () => subscription.remove();
  }, []);

  return null;
}
