import React from "react";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

let mockColorScheme: "light" | "dark" | null = "dark";
let mockReducedMotion = false;

jest.mock("react-native", () => ({
  View: ({ children, style, ...props }: Record<string, unknown>) =>
    React.createElement(
      "div",
      {
        "data-testid": props.testID,
        "aria-label": props.accessibilityLabel,
        "data-role": props.accessibilityRole,
        "data-bg": (style as { backgroundColor?: string } | undefined)?.backgroundColor,
      },
      children as React.ReactNode,
    ),
  Text: ({ children, style }: Record<string, unknown>) =>
    React.createElement(
      "span",
      { "data-color": (style as { color?: string } | undefined)?.color },
      children as React.ReactNode,
    ),
  useColorScheme: () => mockColorScheme,
}));

jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: {
    View: ({ children }: { children?: React.ReactNode }) =>
      React.createElement("div", { "data-animated": "true" }, children),
  },
  Easing: { inOut: () => ({}), ease: {} },
  cancelAnimation: jest.fn(),
  useReducedMotion: () => mockReducedMotion,
  useSharedValue: (initial: number) => ({ value: initial }),
  useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
  withRepeat: jest.fn((v: unknown) => v),
  withSequence: jest.fn((v: unknown) => v),
  withTiming: jest.fn((v: unknown) => v),
}));

jest.mock("react-native-svg", () => ({
  __esModule: true,
  default: ({ children, ...props }: Record<string, unknown>) =>
    React.createElement("svg", { "data-size": props.width }, children as React.ReactNode),
  Circle: (props: Record<string, unknown>) => React.createElement("circle", props),
  Line: (props: Record<string, unknown>) => React.createElement("line", props),
  Path: (props: Record<string, unknown>) => React.createElement("path", { fill: props.fill }),
  Polygon: (props: Record<string, unknown>) => React.createElement("polygon", { fill: props.fill }),
}));

jest.mock("expo-router", () => ({
  Redirect: () => null,
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

let mockThemePreference: "system" | "light" | "dark" = "dark";

jest.mock("../stores/themeStore", () => ({
  useThemeStore: (selector: (s: { preference: "system" | "light" | "dark" }) => unknown) =>
    selector({ preference: mockThemePreference }),
}));

jest.mock("../stores/authStore", () => ({
  useAuthStore: jest.fn(),
}));

jest.mock("./ui/AppButton", () => ({
  AppButton: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("button", null, children),
}));

jest.mock("./skeletons/AuthLoadingSkeleton", () => ({
  AuthLoadingSkeleton: () => React.createElement("div", { "data-testid": "legacy-auth-skeleton" }),
}));

import { AuthLoadingScreen } from "./AuthGate";

describe("AuthLoadingScreen / BootScreen", () => {
  beforeEach(() => {
    mockColorScheme = "dark";
    mockThemePreference = "dark";
    mockReducedMotion = false;
  });

  it("renders the branded ESmash BootScreen with accessible label instead of the legacy auth skeleton", () => {
    const html = renderToStaticMarkup(React.createElement(AuthLoadingScreen));

    expect(html).toContain('data-testid="boot-screen"');
    expect(html).toContain('aria-label="Checking your session..."');
    expect(html).toContain('data-role="progressbar"');
    expect(html).toContain("ESmash");
    expect(html).toContain("Checking your session...");
    expect(html).not.toContain("legacy-auth-skeleton");
  });

  it("forwards custom status labels such as sign-in completion", () => {
    const html = renderToStaticMarkup(
      React.createElement(AuthLoadingScreen, { label: "Completing sign-in..." }),
    );
    expect(html).toContain("Completing sign-in...");
  });

  it("renders Deep Court Night (#080E12) on pre-hydration boot even when OS scheme is light", () => {
    mockColorScheme = "light";
    mockThemePreference = "dark";
    const html = renderToStaticMarkup(React.createElement(AuthLoadingScreen));
    expect(html).toContain('data-bg="#080E12"');
  });

  it("adapts palette between dark and light appearance modes", () => {
    mockColorScheme = "dark";
    const darkHtml = renderToStaticMarkup(React.createElement(AuthLoadingScreen));
    expect(darkHtml).toContain('data-bg="#080E12"');
    expect(darkHtml).toContain('fill="#A3E635"');

    mockThemePreference = "light";
    mockColorScheme = "light";
    const lightHtml = renderToStaticMarkup(React.createElement(AuthLoadingScreen));
    expect(lightHtml).toContain('data-bg="#F4F8F6"');
    expect(lightHtml).toContain('fill="#047857"');
  });
});
