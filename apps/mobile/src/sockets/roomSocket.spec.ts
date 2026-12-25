type Listener = (...args: unknown[]) => void;

class FakeEmitter {
  listeners = new Map<string, Listener[]>();

  on(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  emitLocal(event: string, ...args: unknown[]) {
    for (const listener of this.listeners.get(event) ?? []) listener(...args);
  }

  removeAllListeners() {
    this.listeners.clear();
  }
}

class FakeSocket extends FakeEmitter {
  connected = false;
  io = new FakeEmitter();
  emit = jest.fn();
  disconnect = jest.fn(() => {
    this.connected = false;
  });
  connect = jest.fn();
  auth: unknown = {};
}

const mockIo = jest.fn();

jest.mock("socket.io-client", () => ({
  io: (...args: unknown[]) => mockIo(...args),
}));

jest.mock("../lib/alertService", () => ({
  handleCourtCallEvent: jest.fn(),
  handleCourtCallUpdatedEvent: jest.fn(),
  handleFinishedEvent: jest.fn(),
  handleMatchStartedEvent: jest.fn(),
  handleNearEndEvent: jest.fn(),
}));

import { handleCourtCallEvent, handleFinishedEvent } from "../lib/alertService";
import { useRoomStore } from "../stores/roomStore";
import {
  connectRoomSocket,
  disconnectRoomSocket,
  resyncRoomSocket,
  setRoomSocketToken,
  subscribeMatchEvents,
} from "./roomSocket";

describe("roomSocket", () => {
  let socket: FakeSocket;

  beforeEach(() => {
    mockIo.mockReset();
    (handleCourtCallEvent as jest.Mock).mockClear();
    (handleFinishedEvent as jest.Mock).mockClear();
    socket = new FakeSocket();
    mockIo.mockImplementation(() => socket);
    setRoomSocketToken(null);
    useRoomStore.setState({
      snapshot: null,
      activeRoomId: null,
      isConnected: false,
      connectionStatus: "connecting",
      reconnectAttempt: 0,
      connectionError: null,
    });
  });

  afterEach(() => {
    disconnectRoomSocket();
  });

  it("joins the active room on connect and records connection state", () => {
    connectRoomSocket("room-1");
    expect(mockIo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ reconnectionAttempts: 5 }),
    );
    expect(useRoomStore.getState().connectionStatus).toBe("connecting");

    socket.connected = true;
    socket.emitLocal("connect");

    expect(useRoomStore.getState()).toMatchObject({
      isConnected: true,
      connectionStatus: "connected",
      connectionError: null,
    });
    expect(socket.emit).toHaveBeenCalledWith("room:join", { roomId: "room-1" });
  });

  it("surfaces connect_error, reconnect_attempt and reconnect_failed states", () => {
    connectRoomSocket("room-1");

    socket.emitLocal("connect_error", new Error("websocket error"));
    expect(useRoomStore.getState()).toMatchObject({
      connectionStatus: "reconnecting",
      isConnected: false,
      connectionError: "websocket error",
    });

    socket.io.emitLocal("reconnect_attempt", 2);
    expect(useRoomStore.getState()).toMatchObject({
      connectionStatus: "reconnecting",
      reconnectAttempt: 2,
      connectionError: "websocket error",
    });

    socket.io.emitLocal("reconnect_failed");
    expect(useRoomStore.getState()).toMatchObject({
      connectionStatus: "failed",
      isConnected: false,
    });
    expect(useRoomStore.getState().connectionError).toContain("Resync");
  });

  it("marks transport loss as reconnecting and server disconnects as failed", () => {
    connectRoomSocket("room-1");
    socket.connected = true;
    socket.emitLocal("connect");

    socket.connected = false;
    socket.emitLocal("disconnect", "transport close");
    expect(useRoomStore.getState().connectionStatus).toBe("reconnecting");

    socket.emitLocal("disconnect", "io server disconnect");
    expect(useRoomStore.getState().connectionStatus).toBe("failed");
  });

  it("resync recreates the socket and reconnects without dropping match subscriptions", () => {
    connectRoomSocket("room-1");
    const first = socket;
    const onScoreUpdated = jest.fn();
    subscribeMatchEvents("match-1", { onScoreUpdated });

    const replacement = new FakeSocket();
    mockIo.mockImplementation(() => replacement);
    resyncRoomSocket("room-1");

    expect(first.disconnect).toHaveBeenCalled();
    expect(useRoomStore.getState().connectionStatus).toBe("connecting");
    expect(mockIo).toHaveBeenCalledTimes(2);

    replacement.connected = true;
    replacement.emitLocal("connect");
    expect(useRoomStore.getState().connectionStatus).toBe("connected");
    expect(replacement.emit).toHaveBeenCalledWith("room:join", { roomId: "room-1" });
    expect(replacement.emit).toHaveBeenCalledWith("match:join", { matchId: "match-1" });

    replacement.emitLocal("match:score_updated", { matchId: "match-1", sequence: 3 });
    expect(onScoreUpdated).toHaveBeenCalled();
  });

  it("updates auth token and attempts reconnect", () => {
    connectRoomSocket("room-1");
    socket.connected = true;
    socket.emitLocal("connect");

    setRoomSocketToken("new-token");

    expect(socket.auth).toEqual({ token: "new-token" });
    expect(socket.disconnect).toHaveBeenCalled();
    expect(socket.connect).toHaveBeenCalled();
    expect(useRoomStore.getState().connectionStatus).toBe("connecting");
  });

  it("routes server alert events to the alert service and stores snapshots", () => {
    connectRoomSocket("room-1");
    socket.connected = true;
    socket.emitLocal("connect");

    const snapshot = { id: "room-1", name: "Test Room" };
    socket.emitLocal("room:snapshot", snapshot);
    expect(useRoomStore.getState().snapshot).toEqual(snapshot);

    const callPayload = {
      matchId: "match-1",
      callAttempt: 1,
      courtId: "court-1",
      courtLabel: "Court 1",
      roomId: "room-1",
      callDeadline: new Date().toISOString(),
      matchType: "DOUBLES",
      format: "SINGLE_SET_21",
      players: [],
    };
    socket.emitLocal("court:call", callPayload);
    expect(handleCourtCallEvent).toHaveBeenCalledWith(callPayload);

    const finishedPayload = {
      matchId: "match-1",
      roomId: "room-1",
      courtId: "court-1",
      courtLabel: "Court 1",
      status: "COMPLETED",
      winningTeam: 1,
      setsJson: [{ setNumber: 1, team1Score: 21, team2Score: 18 }],
      currentSet: 1,
    };
    socket.emitLocal("match:finished", finishedPayload);
    expect(handleFinishedEvent).toHaveBeenCalledWith(finishedPayload);
  });

  it("joins and leaves match rooms through subscriptions", () => {
    connectRoomSocket("room-1");
    socket.connected = true;
    socket.emitLocal("connect");

    const onScoreUpdated = jest.fn();
    const onFinished = jest.fn();
    const unsubscribe = subscribeMatchEvents("match-1", { onScoreUpdated, onFinished });

    expect(socket.emit).toHaveBeenCalledWith("match:join", { matchId: "match-1" });
    socket.emitLocal("match:score_updated", { matchId: "match-1", sequence: 2 });
    socket.emitLocal("match:finished", { matchId: "match-1", status: "COMPLETED" });
    expect(onScoreUpdated).toHaveBeenCalled();
    expect(onFinished).toHaveBeenCalled();

    unsubscribe();
    expect(socket.emit).toHaveBeenCalledWith("match:leave", { matchId: "match-1" });
  });
});
