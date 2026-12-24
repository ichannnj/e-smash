import { io, type Socket } from "socket.io-client";
import { WS_EVENTS, type RoomSnapshot } from "@esmash/shared";
import { ENV } from "../lib/env";
import { useRoomStore } from "../stores/roomStore";

let socket: Socket | null = null;
let activeRoomId: string | null = null;
let socketToken: string | null = null;

export function connectRoomSocket(roomId: string): () => void {
  activeRoomId = roomId;

  if (!socket) {
    socket = io(ENV.API_URL, {
      transports: ["websocket", "polling"],
      auth: (cb) => cb({ token: socketToken ?? "" }),
    });

    socket.on("connect", () => {
      useRoomStore.getState().setConnected(true);
      if (activeRoomId) {
        socket?.emit(WS_EVENTS.CLIENT.ROOM_JOIN, { roomId: activeRoomId });
      }
    });

    socket.on("disconnect", () => {
      useRoomStore.getState().setConnected(false);
    });

    socket.on(WS_EVENTS.SERVER.ROOM_SNAPSHOT, (snapshot: RoomSnapshot) => {
      useRoomStore.getState().setSnapshot(snapshot);
    });
  } else if (socket.connected) {
    useRoomStore.getState().setConnected(true);
    socket.emit(WS_EVENTS.CLIENT.ROOM_JOIN, { roomId });
  }

  return () => {
    if (activeRoomId === roomId) {
      disconnectRoomSocket();
    }
  };
}

export function setRoomSocketToken(token: string | null): void {
  if (socketToken === token) return;
  socketToken = token;
  if (!socket) return;

  socket.auth = { token: token ?? "" };
  socket.disconnect();
  socket.connect();
}

export function disconnectRoomSocket(): void {
  activeRoomId = null;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  useRoomStore.getState().setConnected(false);
}
