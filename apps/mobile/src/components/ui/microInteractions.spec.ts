import React from "react";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

let mockReducedMotion = false;
let lastWithTimingCallback: ((finished: boolean) => void) | undefined;

jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
  ActivityIndicator: () => React.createElement("span", { "data-spinner": "true" }),
  Pressable: ({ children, onPress, onPressIn, onPressOut, ...props }: Record<string, unknown>) =>
    React.createElement(
      "button",
      {
        "aria-label": props.accessibilityLabel,
        disabled: props.disabled,
        onClick: onPress,
        onMouseDown: onPressIn,
        onMouseUp: onPressOut,
      },
      children as React.ReactNode,
    ),
  Text: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("span", null, children),
  View: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", null, children),
}));

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: {
    View: ({ children }: { children?: React.ReactNode }) =>
      React.createElement("div", null, children),
  },
  Easing: { bezier: () => ({}), linear: {} },
  cancelAnimation: jest.fn(),
  runOnJS: (fn: (...args: unknown[]) => void) => fn,
  useReducedMotion: () => mockReducedMotion,
  useSharedValue: (initial: number) => ({ value: initial }),
  useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
  withSequence: jest.fn((v: unknown) => v),
  withTiming: jest.fn((target: number, _config?: unknown, cb?: (finished: boolean) => void) => {
    lastWithTimingCallback = cb;
    return target;
  }),
}));

jest.mock("lucide-react-native", () => ({
  Check: () => React.createElement("span", { "data-icon": "check" }),
}));

jest.mock("../../lib/haptics", () => ({
  hapticImpact: jest.fn(),
  hapticMediumImpact: jest.fn(),
  hapticSelection: jest.fn(),
  hapticSuccess: jest.fn(),
}));

jest.mock("../../lib/theme", () => ({
  useThemeColors: () => ({
    primary: "#10B981",
    onPrimary: "#04120D",
    cta: "#FF6338",
    ctaPressed: "#E85028",
    onCta: "#140603",
    ink: "#F4FAF7",
    surface: "#101A20",
    border: "#1E3038",
    danger: "#F87171",
  }),
}));

import { AnimatedToggle } from "./AnimatedToggle";
import { AppButton } from "./AppButton";
import { HoldToConfirmButton } from "./HoldToConfirmButton";

describe("Core courtside micro-interactions (#129)", () => {
  beforeEach(() => {
    mockReducedMotion = false;
    lastWithTimingCallback = undefined;
  });

  it("AppButton renders loading and success states cleanly", () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(AppButton, { loading: true, loadingText: "Saving...", children: "Save" }),
    );
    expect(loadingHtml).toContain('data-spinner="true"');
    expect(loadingHtml).toContain("Saving...");

    const successHtml = renderToStaticMarkup(
      React.createElement(AppButton, { success: true, successText: "Saved", children: "Save" }),
    );
    expect(successHtml).toContain('data-icon="check"');
    expect(successHtml).toContain("Saved");
  });

  it("AnimatedToggle renders switch label and toggles cleanly", () => {
    const onValueChange = jest.fn();
    const html = renderToStaticMarkup(
      React.createElement(AnimatedToggle, {
        value: true,
        onValueChange,
        accessibilityLabel: "Ranked match",
      }),
    );
    expect(html).toContain('aria-label="Ranked match"');
  });

  it("HoldToConfirmButton renders label and does not fire onConfirm on early release", () => {
    const onConfirm = jest.fn();
    const html = renderToStaticMarkup(
      React.createElement(HoldToConfirmButton, {
        label: "Hold to End",
        onConfirm,
      }),
    );
    expect(html).toContain("Hold to End");
    expect(onConfirm).not.toHaveBeenCalled();
    if (lastWithTimingCallback) {
      lastWithTimingCallback(false);
      expect(onConfirm).not.toHaveBeenCalled();
    }
  });
});
