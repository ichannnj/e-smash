import { create } from "zustand";
import type { RoomSnapshot } from "@esmash/shared";

export type RoomConnectionStatus =
  "connected" | "connecting" | "reconnecting" | "disconnected" | "failed";

export interface RoomConnectionOptions {
  attempt?: number;
  error?: string | null;
}

interface RoomState {
  snapshot: RoomSnapshot | null;
  isConnected: boolean;
  connectionStatus: RoomConnectionStatus;
  reconnectAttempt: number;
  connectionError: string | null;
  setSnapshot: (snapshot: RoomSnapshot | null) => void;
  setConnected: (connected: boolean) => void;
  setConnectionState: (status: RoomConnectionStatus, options?: RoomConnectionOptions) => void;
}

export const useRoomStore = create<RoomState>((set) => ({
  snapshot: null,
  isConnected: false,
  connectionStatus: "connecting",
  reconnectAttempt: 0,
  connectionError: null,
  setSnapshot: (snapshot) => set({ snapshot }),
  setConnected: (isConnected) =>
    set({
      isConnected,
      connectionStatus: isConnected ? "connected" : "disconnected",
      reconnectAttempt: 0,
      connectionError: isConnected ? null : "Live updates disconnected.",
    }),
  setConnectionState: (connectionStatus, options = {}) =>
    set({
      connectionStatus,
      isConnected: connectionStatus === "connected",
      reconnectAttempt: options.attempt ?? 0,
      connectionError: options.error ?? null,
    }),
}));
