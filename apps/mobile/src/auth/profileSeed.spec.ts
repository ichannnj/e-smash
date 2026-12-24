import { profileSeedFromIdentity } from "./profileSeed";

describe("profileSeedFromIdentity", () => {
  it("prefills Google display name and avatar", () => {
    expect(
      profileSeedFromIdentity({
        displayName: "Alex Rivera",
        avatarUrl: "https://example.com/alex.png",
      }),
    ).toEqual({
      displayName: "Alex Rivera",
      avatarUrl: "https://example.com/alex.png",
    });
  });

  it("returns empty fields when identity is absent", () => {
    expect(profileSeedFromIdentity(null)).toEqual({ displayName: "", avatarUrl: "" });
  });
});
