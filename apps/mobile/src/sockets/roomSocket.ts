import { io, type Socket } from "socket.io-client";
import {
  WS_EVENTS,
  type CourtCallEventPayload,
  type CourtCallUpdatedPayload,
  type CourtMatchStartedPayload,
  type MatchFinishedPayload,
  type MatchNearEndPayload,
  type MatchScoreUpdatedPayload,
  type RoomSnapshot,
} from "@esmash/shared";
import { ENV } from "../lib/env";
import {
  handleCourtCallEvent,
  handleCourtCallUpdatedEvent,
  handleFinishedEvent,
  handleMatchStartedEvent,
  handleNearEndEvent,
} from "../lib/alertService";
import { useRoomStore } from "../stores/roomStore";

export interface MatchEventHandlers {
  onScoreUpdated?: (payload: MatchScoreUpdatedPayload) => void;
  onFinished?: (payload: MatchFinishedPayload) => void;
}

const matchHandlers = new Map<string, Set<MatchEventHandlers>>();
const joinedMatches = new Set<string>();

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

function emitRoomAndMatchJoins(): void {
  if (!socket?.connected) return;
  if (activeRoomId) {
    socket.emit(WS_EVENTS.CLIENT.ROOM_JOIN, { roomId: activeRoomId });
  }
  for (const matchId of joinedMatches) {
    socket.emit(WS_EVENTS.CLIENT.MATCH_JOIN, { matchId });
  }
}

function dispatchMatchEvent(
  matchId: string,
  event: "score" | "finished",
  payload: MatchScoreUpdatedPayload | MatchFinishedPayload,
): void {
  const listeners = matchHandlers.get(matchId);
  if (!listeners) return;
  for (const handlers of listeners) {
    if (event === "score") {
      handlers.onScoreUpdated?.(payload as MatchScoreUpdatedPayload);
    } else {
      handlers.onFinished?.(payload as MatchFinishedPayload);
    }
  }
}

function attachServerListeners(sock: Socket): void {
  sock.on(WS_EVENTS.SERVER.ROOM_SNAPSHOT, (snapshot: RoomSnapshot) => {
    useRoomStore.getState().setSnapshot(snapshot);
  });

  sock.on(WS_EVENTS.SERVER.COURT_CALL, (payload: CourtCallEventPayload) => {
    handleCourtCallEvent(payload);
  });

  sock.on(WS_EVENTS.SERVER.COURT_CALL_UPDATED, (payload: CourtCallUpdatedPayload) => {
    handleCourtCallUpdatedEvent(payload);
  });

  sock.on(WS_EVENTS.SERVER.COURT_MATCH_STARTED, (payload: CourtMatchStartedPayload) => {
    handleMatchStartedEvent(payload);
  });

  sock.on(WS_EVENTS.SERVER.MATCH_NEAR_END, (payload: MatchNearEndPayload) => {
    handleNearEndEvent(payload);
  });

  sock.on(WS_EVENTS.SERVER.MATCH_FINISHED, (payload: MatchFinishedPayload) => {
    handleFinishedEvent(payload);
    dispatchMatchEvent(payload.matchId, "finished", payload);
  });

  sock.on(WS_EVENTS.SERVER.MATCH_SCORE_UPDATED, (payload: MatchScoreUpdatedPayload) => {
    dispatchMatchEvent(payload.matchId, "score", payload);
  });
}

function createSocket(): Socket {
  useRoomStore.getState().setConnectionState("connecting");
  const client = io(ENV.API_URL, {
    transports: ["websocket", "polling"],
    reconnectionAttempts: 5,
    auth: (cb) => cb({ token: socketToken ?? "" }),
  });

  client.on("connect", () => {
    useRoomStore.getState().setConnectionState("connected");
    emitRoomAndMatchJoins();
  });

  client.on("disconnect", (reason: string) => {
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

  client.on("connect_error", (error: unknown) => {
    const state = useRoomStore.getState();
    state.setConnectionState("reconnecting", {
      attempt: state.reconnectAttempt,
      error: messageFromError(error),
    });
  });

  client.io.on("reconnect_attempt", (attempt: number) => {
    const state = useRoomStore.getState();
    state.setConnectionState("reconnecting", {
      attempt,
      error: state.connectionError,
    });
  });

  client.io.on("reconnect_error", (error: unknown) => {
    const state = useRoomStore.getState();
    state.setConnectionState("reconnecting", {
      attempt: state.reconnectAttempt,
      error: messageFromError(error),
    });
  });

  client.io.on("reconnect_failed", () => {
    useRoomStore.getState().setConnectionState("failed", {
      error: "Could not reconnect to live updates. Tap Resync to retry.",
    });
  });

  attachServerListeners(client);
  return client;
}

/**
 * Persistent room socket connection. Callers keep this socket alive across
 * screens while the room is active; explicit cleanup happens on room leave,
 * room end, or sign out.
 */
export function connectRoomSocket(roomId: string): void {
  const roomChanged = activeRoomId !== null && activeRoomId !== roomId;
  activeRoomId = roomId;
  if (!socket) {
    socket = createSocket();
    return;
  }
  if (roomChanged) {
    teardownSocket();
    useRoomStore.getState().setConnectionState("connecting");
    socket = createSocket();
    return;
  }
  if (socket.connected) {
    useRoomStore.getState().setConnectionState("connected");
    emitRoomAndMatchJoins();
  }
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
  joinedMatches.clear();
  matchHandlers.clear();
  const store = useRoomStore.getState();
  store.setActiveRoom(null);
  store.setConnectionState("disconnected");
}

export function subscribeMatchEvents(matchId: string, handlers: MatchEventHandlers): () => void {
  let listeners = matchHandlers.get(matchId);
  if (!listeners) {
    listeners = new Set();
    matchHandlers.set(matchId, listeners);
  }
  listeners.add(handlers);

  if (!joinedMatches.has(matchId)) {
    joinedMatches.add(matchId);
    if (socket?.connected) {
      socket.emit(WS_EVENTS.CLIENT.MATCH_JOIN, { matchId });
    }
  }

  return () => {
    const current = matchHandlers.get(matchId);
    current?.delete(handlers);
    if (current && current.size > 0) return;
    matchHandlers.delete(matchId);
    if (joinedMatches.delete(matchId) && socket?.connected) {
      socket.emit(WS_EVENTS.CLIENT.MATCH_LEAVE, { matchId });
    }
  };
}
