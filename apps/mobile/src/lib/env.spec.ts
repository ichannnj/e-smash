import {
  getAppHostLabel,
  getAppUrl,
  getClubJoinUrl,
  getRoomJoinUrl,
  normalizeAppBaseUrl,
} from "./env";
import { parseDeepEntryParams, usePendingDeepEntryStore } from "../stores/pendingDeepEntryStore";

describe("App URL builders (#128)", () => {
  it("defaults to https://e-smash.onrender.com/ and strips trailing slashes", () => {
    expect(normalizeAppBaseUrl("https://e-smash.onrender.com///")).toBe(
      "https://e-smash.onrender.com",
    );
    expect(getAppUrl("https://e-smash.onrender.com")).toBe("https://e-smash.onrender.com/");
    expect(getAppHostLabel("https://e-smash.onrender.com/")).toBe("e-smash.onrender.com");
  });

  it("builds normalized room and club join URLs", () => {
    expect(getRoomJoinUrl(" smash7 ", "https://e-smash.onrender.com")).toBe(
      "https://e-smash.onrender.com/?join=SMASH7",
    );
    expect(getClubJoinUrl(" club99 ", "https://e-smash.onrender.com/")).toBe(
      "https://e-smash.onrender.com/?club=CLUB99",
    );
  });
});

describe("pendingDeepEntryStore (#128)", () => {
  beforeEach(() => {
    usePendingDeepEntryStore.getState().clear();
  });

  it("parses ?join=<CODE> and ?club=<CODE> query params", () => {
    expect(parseDeepEntryParams({ join: " smash7 " })).toEqual({ kind: "join", code: "SMASH7" });
    expect(parseDeepEntryParams({ club: ["club99"] })).toEqual({ kind: "club", code: "CLUB99" });
    expect(parseDeepEntryParams({ join: "x" })).toBeNull();
  });

  it("preserves deep entry across auth redirects until consumed", () => {
    usePendingDeepEntryStore.getState().captureFromParams({ join: "SMASH7" });
    expect(usePendingDeepEntryStore.getState().pending).toEqual({
      kind: "join",
      code: "SMASH7",
    });

    const consumed = usePendingDeepEntryStore.getState().consume();
    expect(consumed).toEqual({ kind: "join", code: "SMASH7" });
    expect(usePendingDeepEntryStore.getState().pending).toBeNull();
  });
});
