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

import { useRoomStore } from "../stores/roomStore";
import {
  connectRoomSocket,
  disconnectRoomSocket,
  resyncRoomSocket,
  setRoomSocketToken,
} from "./roomSocket";

describe("roomSocket", () => {
  let socket: FakeSocket;

  beforeEach(() => {
    mockIo.mockReset();
    socket = new FakeSocket();
    mockIo.mockImplementation(() => socket);
    setRoomSocketToken(null);
    useRoomStore.setState({
      snapshot: null,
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

  it("resync recreates the socket and reconnects", () => {
    connectRoomSocket("room-1");
    const first = socket;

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
});
