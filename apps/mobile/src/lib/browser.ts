export interface BrowserWindowLike {
  location: {
    origin: string;
    href: string;
  };
  localStorage: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };
}

export function getBrowserWindow(): BrowserWindowLike | undefined {
  return (globalThis as { window?: BrowserWindowLike }).window;
}
