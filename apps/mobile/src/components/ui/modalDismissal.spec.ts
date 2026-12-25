import React from "react";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

type CapturedNode = {
  type: string;
  props: Record<string, unknown>;
};

const cleanups: Array<() => void> = [];
const pendingEffects: Array<() => void | (() => void)> = [];
let capturedNodes: CapturedNode[] = [];
let mockPlatformOS: "web" | "ios" | "android" = "web";
let mockBottomInset = 34;

const keyListeners = new Set<(event: { key?: string; preventDefault?: () => void }) => void>();

jest.mock("react", () => {
  const actual = jest.requireActual("react");
  return {
    ...actual,
    useEffect: (fn: () => void | (() => void)) => {
      pendingEffects.push(fn);
    },
    useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
  };
});

jest.mock("react-native", () => {
  const capture =
    (type: string, tag = "div") =>
    ({ children, ...props }: Record<string, unknown>) => {
      capturedNodes.push({ type, props });
      return React.createElement(
        tag,
        { "data-type": type, "data-testid": props.testID },
        children as React.ReactNode,
      );
    };

  return {
    Platform: {
      get OS() {
        return mockPlatformOS;
      },
    },
    Modal: capture("Modal"),
    KeyboardAvoidingView: capture("KeyboardAvoidingView"),
    View: capture("View"),
    ScrollView: capture("ScrollView"),
    Pressable: capture("Pressable", "button"),
    Text: capture("Text", "span"),
    ActivityIndicator: capture("ActivityIndicator", "span"),
  };
});

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: {
    View: ({ children }: { children?: React.ReactNode }) =>
      React.createElement("div", { "data-animated": "true" }, children),
    createAnimatedComponent: (comp: unknown) => comp,
  },
  Easing: { inOut: () => ({}), ease: {}, bezier: () => ({}), linear: {} },
  Extrapolation: { CLAMP: "clamp" },
  interpolate: (v: number) => v,
  runOnJS: (fn: (...args: unknown[]) => void) => fn,
  cancelAnimation: jest.fn(),
  useReducedMotion: () => false,
  useSharedValue: (initial: number) => ({ value: initial }),
  useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
  withRepeat: jest.fn((v: unknown) => v),
  withSequence: jest.fn((v: unknown) => v),
  withSpring: jest.fn((v: unknown) => v),
  withTiming: jest.fn((v: unknown) => v),
}));

jest.mock("react-native-gesture-handler", () => {
  const createPan = () => {
    const chain = {
      enabled: () => chain,
      activeOffsetY: () => chain,
      onUpdate: () => chain,
      onEnd: () => chain,
      onFinalize: () => chain,
    };
    return chain;
  };
  return {
    Gesture: { Pan: createPan },
    GestureDetector: ({ children }: { children?: React.ReactNode }) => children ?? null,
    GestureHandlerRootView: ({ children }: { children?: React.ReactNode }) =>
      React.createElement("div", { "data-gesture-root": "true" }, children),
  };
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: mockBottomInset, left: 0 }),
}));

jest.mock("lucide-react-native", () => ({
  X: () => null,
  Trophy: () => null,
  Clock: () => null,
  RotateCcw: () => null,
  Share2: () => null,
}));

jest.mock("../share/ShareCardModal", () => ({
  ShareCardModal: () => null,
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
}));

jest.mock("../../lib/haptics", () => ({
  hapticImpact: jest.fn(),
  hapticMediumImpact: jest.fn(),
  hapticSelection: jest.fn(),
  hapticSuccess: jest.fn(),
  hapticWarning: jest.fn(),
}));

import { BottomSheetModal } from "./BottomSheetModal";
import { RoomOverrideModal } from "../room/RoomOverrideModal";
import { MatchFinishedModal } from "../alerts/MatchFinishedModal";
import { CourtCallModal } from "../alerts/CourtCallModal";
import { MatchConfirmModal } from "../match/MatchConfirmModal";
import { useAlertStore } from "../../stores/alertStore";

function resetHarness() {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
  pendingEffects.length = 0;
  capturedNodes = [];
  keyListeners.clear();
  mockPlatformOS = "web";
  mockBottomInset = 34;
  (globalThis as unknown as { document?: unknown }).document = {
    addEventListener: (type: string, listener: (e: { key?: string }) => void) => {
      if (type === "keydown") keyListeners.add(listener);
    },
    removeEventListener: (type: string, listener: (e: { key?: string }) => void) => {
      if (type === "keydown") keyListeners.delete(listener);
    },
  };
}

function renderAndFlush(element: React.ReactElement): string {
  const html = renderToStaticMarkup(element);
  while (pendingEffects.length > 0) {
    const cleanup = pendingEffects.shift()?.();
    if (typeof cleanup === "function") cleanups.push(cleanup);
  }
  return html;
}

function dispatchEscape() {
  const preventDefault = jest.fn();
  for (const listener of keyListeners) {
    listener({ key: "Escape", preventDefault });
  }
  return preventDefault;
}

function findByTestId(testID: string): CapturedNode | undefined {
  return capturedNodes.find((n) => n.props.testID === testID);
}

function findByType(type: string): CapturedNode | undefined {
  return capturedNodes.find((n) => n.type === type);
}

describe("Modal dismissal & sheet ergonomics", () => {
  beforeEach(() => {
    resetHarness();
    useAlertStore.setState({ courtCall: null, finishedModal: null });
  });

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    delete (globalThis as unknown as { document?: unknown }).document;
  });

  const renderSheet = (props: Omit<React.ComponentProps<typeof BottomSheetModal>, "children">) =>
    renderAndFlush(
      React.createElement(
        BottomSheetModal,
        { ...props, children: React.createElement("span", null, "Content") },
        React.createElement("span", null, "Content"),
      ),
    );

  describe("BottomSheetModal", () => {
    it("renders modal semantics, drag handle, safe-area padding, and sibling backdrop", () => {
      renderSheet({ visible: true, onClose: jest.fn(), title: "Test Sheet" });

      const modal = findByType("Modal");
      expect(modal?.props.accessibilityViewIsModal).toBe(true);

      const dragHandle = findByTestId("bottom-sheet-drag-handle");
      expect(dragHandle).toBeDefined();

      const scrollView = findByType("ScrollView");
      expect(scrollView?.props.contentContainerStyle).toEqual({ paddingBottom: 46 });

      const backdrop = findByTestId("bottom-sheet-backdrop");
      expect(backdrop).toBeDefined();
      expect(backdrop?.props.children).toBeUndefined();
    });

    it("dismisses on backdrop press and Web Escape when not busy", () => {
      const onClose = jest.fn();
      renderSheet({ visible: true, onClose, title: "Test Sheet" });

      const backdrop = findByTestId("bottom-sheet-backdrop");
      (backdrop?.props.onPress as () => void)();
      expect(onClose).toHaveBeenCalledTimes(1);

      const preventDefault = dispatchEscape();
      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it("suppresses backdrop, Escape, and onRequestClose dismissal while busy", () => {
      const onClose = jest.fn();
      renderSheet({ visible: true, onClose, busy: true, title: "Test Sheet" });

      const backdrop = findByTestId("bottom-sheet-backdrop");
      expect(backdrop?.props.disabled).toBe(true);
      (backdrop?.props.onPress as () => void)();

      const modal = findByType("Modal");
      (modal?.props.onRequestClose as () => void)();

      dispatchEscape();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("does not register Escape listener when hidden or non-web", () => {
      const onClose = jest.fn();
      mockPlatformOS = "ios";
      renderSheet({ visible: true, onClose, title: "Test Sheet" });
      dispatchEscape();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("RoomOverrideModal", () => {
    it("uses BottomSheetModal and respects busy guard", () => {
      const onClose = jest.fn();
      renderAndFlush(
        React.createElement(RoomOverrideModal, {
          visible: true,
          busy: true,
          match: null,
          room: null,
          onClose,
          onSubmit: jest.fn(),
        }),
      );

      const backdrop = findByTestId("bottom-sheet-backdrop");
      expect(backdrop).toBeDefined();
      expect(backdrop?.props.disabled).toBe(true);
      (backdrop?.props.onPress as () => void)();
      dispatchEscape();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("MatchFinishedModal", () => {
    const basePayload = {
      matchId: "m-1",
      roomId: "r-1",
      courtId: "c-1",
      courtLabel: "Court 1",
      winningTeam: 1 as const,
      currentSet: 1,
      setsJson: [{ setNumber: 1, team1Score: 21, team2Score: 18 }],
    };

    it("dismisses on backdrop press and Web Escape when COMPLETED", () => {
      useAlertStore.setState({
        finishedModal: { ...basePayload, status: "COMPLETED" },
      });

      renderAndFlush(React.createElement(MatchFinishedModal));

      const modal = findByType("Modal");
      expect(modal?.props.accessibilityViewIsModal).toBe(true);

      const backdrop = findByTestId("match-finished-backdrop");
      expect(backdrop?.type).toBe("Pressable");
      (backdrop?.props.onPress as () => void)();
      expect(useAlertStore.getState().finishedModal).toBeNull();

      useAlertStore.setState({
        finishedModal: { ...basePayload, status: "COMPLETED" },
      });
      dispatchEscape();
      expect(useAlertStore.getState().finishedModal).toBeNull();
    });

    it("blocks backdrop, Escape, and onRequestClose dismissal when PENDING_CONFIRM", () => {
      useAlertStore.setState({
        finishedModal: { ...basePayload, status: "PENDING_CONFIRM" },
      });

      renderAndFlush(React.createElement(MatchFinishedModal));

      const backdrop = findByTestId("match-finished-backdrop");
      expect(backdrop?.type).toBe("View");
      expect(backdrop?.props.onPress).toBeUndefined();

      const modal = findByType("Modal");
      (modal?.props.onRequestClose as () => void)();
      dispatchEscape();

      expect(useAlertStore.getState().finishedModal).not.toBeNull();
    });
  });

  describe("Time-critical live alerts", () => {
    it("CourtCallModal does not render a dismissible backdrop or Escape handler", () => {
      useAlertStore.setState({
        courtCall: {
          matchId: "m-2",
          roomId: "r-1",
          courtId: "c-1",
          courtLabel: "Court 2",
          callAttempt: 1,
          callDeadline: new Date(Date.now() + 30_000).toISOString(),
          matchType: "DOUBLES",
          format: "SINGLE_SET_21",
          players: [],
        },
      });

      renderAndFlush(React.createElement(CourtCallModal));

      const modal = findByType("Modal");
      expect(modal?.props.accessibilityViewIsModal).toBe(true);
      expect(findByTestId("bottom-sheet-backdrop")).toBeUndefined();
      expect(keyListeners.size).toBe(0);
    });

    it("MatchConfirmModal does not render a dismissible backdrop or Escape handler", () => {
      renderAndFlush(
        React.createElement(MatchConfirmModal, {
          visible: true,
          winningTeam: 1,
          winnerName: "Alice / Bob",
          team1Score: 21,
          team2Score: 19,
          secondsLeft: 45,
          confirming: false,
          undoing: false,
          actionsDisabled: false,
          onRequestClose: jest.fn(),
          onConfirm: jest.fn(),
          onUndo: jest.fn(),
        }),
      );

      const modal = findByType("Modal");
      expect(modal?.props.accessibilityViewIsModal).toBe(true);
      expect(findByTestId("bottom-sheet-backdrop")).toBeUndefined();
      expect(keyListeners.size).toBe(0);
    });
  });
});
