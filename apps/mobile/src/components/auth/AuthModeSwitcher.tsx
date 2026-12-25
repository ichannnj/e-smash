import { SegmentedPillTabs } from "../ui/SegmentedPillTabs";

export type AuthMode = "signin" | "signup";

interface AuthModeSwitcherProps {
  mode: AuthMode;
  disabled: boolean;
  onChange: (next: AuthMode) => void;
}

const AUTH_MODE_OPTIONS = [
  { value: "signin", label: "Sign in" },
  { value: "signup", label: "Create account" },
] as const;

export function AuthModeSwitcher({ mode, disabled, onChange }: AuthModeSwitcherProps) {
  return (
    <SegmentedPillTabs
      options={AUTH_MODE_OPTIONS}
      value={mode}
      onChange={onChange}
      disabled={disabled}
      accessibilityLabel="Authentication mode"
      className="mb-5 flex-row rounded-xl bg-court-surface p-1"
    />
  );
}
