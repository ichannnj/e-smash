import { io, type Socket } from "socket.io-client";
import { WS_EVENTS, type RoomSnapshot } from "@esmash/shared";
import { ENV } from "../lib/env";
import { useRoomStore } from "../stores/roomStore";

let socket: Socket | null = null;
let activeRoomId: string | null = null;
let socketToken: string | null = null;

function messageFromError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "Unable to connect to live updates.";
}

function teardownSocket(): void {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket.io.removeAllListeners();
  socket = null;
}

export function connectRoomSocket(roomId: string): () => void {
  activeRoomId = roomId;

  if (!socket) {
    useRoomStore.getState().setConnectionState("connecting");

    socket = io(ENV.API_URL, {
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
      auth: (cb) => cb({ token: socketToken ?? "" }),
    });

    socket.on("connect", () => {
      useRoomStore.getState().setConnectionState("connected");
      if (activeRoomId) {
        socket?.emit(WS_EVENTS.CLIENT.ROOM_JOIN, { roomId: activeRoomId });
      }
    });

    socket.on("disconnect", (reason: string) => {
      if (reason === "io client disconnect") {
        useRoomStore.getState().setConnectionState("disconnected");
        return;
      }
      if (reason === "io server disconnect") {
        useRoomStore.getState().setConnectionState("failed", {
          error: "Connection closed by the server. Tap Resync to reconnect.",
        });
        return;
      }
      const state = useRoomStore.getState();
      state.setConnectionState("reconnecting", {
        attempt: state.reconnectAttempt,
        error: "Connection lost — reconnecting…",
      });
    });

    socket.on("connect_error", (error: unknown) => {
      const state = useRoomStore.getState();
      state.setConnectionState("reconnecting", {
        attempt: state.reconnectAttempt,
        error: messageFromError(error),
      });
    });

    socket.io.on("reconnect_attempt", (attempt: number) => {
      const state = useRoomStore.getState();
      state.setConnectionState("reconnecting", {
        attempt,
        error: state.connectionError,
      });
    });

    socket.io.on("reconnect_error", (error: unknown) => {
      const state = useRoomStore.getState();
      state.setConnectionState("reconnecting", {
        attempt: state.reconnectAttempt,
        error: messageFromError(error),
      });
    });

    socket.io.on("reconnect_failed", () => {
      useRoomStore.getState().setConnectionState("failed", {
        error: "Could not reconnect to live updates. Tap Resync to retry.",
      });
    });

    socket.on(WS_EVENTS.SERVER.ROOM_SNAPSHOT, (snapshot: RoomSnapshot) => {
      useRoomStore.getState().setSnapshot(snapshot);
    });
  } else if (socket.connected) {
    useRoomStore.getState().setConnectionState("connected");
    socket.emit(WS_EVENTS.CLIENT.ROOM_JOIN, { roomId });
  }

  return () => {
    if (activeRoomId === roomId) {
      disconnectRoomSocket();
    }
  };
}

export function resyncRoomSocket(roomId: string): void {
  activeRoomId = roomId;
  teardownSocket();
  useRoomStore.getState().setConnectionState("connecting");
  connectRoomSocket(roomId);
}

export function setRoomSocketToken(token: string | null): void {
  if (socketToken === token) return;
  socketToken = token;
  if (!socket) return;

  socket.auth = { token: token ?? "" };
  socket.disconnect();
  useRoomStore.getState().setConnectionState("connecting");
  socket.connect();
}

export function disconnectRoomSocket(): void {
  activeRoomId = null;
  teardownSocket();
  useRoomStore.getState().setConnectionState("disconnected");
}
