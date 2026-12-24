const asyncMap = new Map<string, string>();
const secureMap = new Map<string, string>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => asyncMap.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      asyncMap.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      asyncMap.delete(k);
    }),
  },
}));

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (k: string) => secureMap.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    secureMap.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    secureMap.delete(k);
  }),
}));

jest.mock("react-native", () => ({
  Platform: { OS: "ios" },
}));

jest.mock("react-native-get-random-values", () => ({}));

import { LargeSecureStore } from "./authStorage";

describe("LargeSecureStore", () => {
  beforeEach(() => {
    asyncMap.clear();
    secureMap.clear();
  });

  it("encrypts and decrypts oversized (>2048-byte) session payloads", async () => {
    const store = new LargeSecureStore();
    const oversizedPayload = JSON.stringify({
      access_token: "a".repeat(2500),
      refresh_token: "r".repeat(512),
    });

    await store.setItem("sb-session", oversizedPayload);

    // Ciphertext in AsyncStorage should be hex-encoded and not contain plaintext
    const ciphertext = asyncMap.get("sb-session")!;
    expect(ciphertext).toBeDefined();
    expect(ciphertext).not.toContain("access_token");
    expect(ciphertext).not.toContain("61".repeat(20));
    // Key in SecureStore should be 64 hex chars (256-bit)
    expect(secureMap.get("sb-session")).toHaveLength(64);

    const restored = await store.getItem("sb-session");
    expect(restored).toBe(oversizedPayload);
  });

  it("cleans up both AsyncStorage and SecureStore on removeItem", async () => {
    const store = new LargeSecureStore();
    await store.setItem("sb-session", "secret-session");
    await store.removeItem("sb-session");

    expect(asyncMap.has("sb-session")).toBe(false);
    expect(secureMap.has("sb-session")).toBe(false);
    expect(await store.getItem("sb-session")).toBeNull();
  });

  it("returns null if SecureStore key is missing", async () => {
    const store = new LargeSecureStore();
    asyncMap.set("sb-session", "deadbeef");
    expect(await store.getItem("sb-session")).toBeNull();
  });
});
