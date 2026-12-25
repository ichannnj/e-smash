import { createActionLock, withActionLock } from "./actionLock";

describe("actionLock", () => {
  it("locks a key synchronously and ignores duplicate acquisitions", () => {
    const lock = createActionLock();
    expect(lock.tryAcquire("save")).toBe(true);
    expect(lock.isLocked("save")).toBe(true);
    expect(lock.tryAcquire("save")).toBe(false);
  });

  it("isolates pending keys per action", () => {
    const lock = createActionLock();
    expect(lock.tryAcquire("join")).toBe(true);
    expect(lock.tryAcquire("create")).toBe(true);
    expect(lock.snapshot()).toEqual(new Set(["join", "create"]));
  });

  it("releases keys after success and failure", async () => {
    const lock = createActionLock();
    const ok = await withActionLock(lock, "save", async () => "saved");
    expect(ok).toEqual({ acquired: true, value: "saved" });
    expect(lock.isLocked("save")).toBe(false);

    await expect(
      withActionLock(lock, "save", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(lock.isLocked("save")).toBe(false);
    expect(lock.tryAcquire("save")).toBe(true);
  });

  it("does not run an action while its key is already locked", async () => {
    const lock = createActionLock();
    lock.tryAcquire("save");
    const action = jest.fn(async () => "ignored");
    const result = await withActionLock(lock, "save", action);
    expect(result).toEqual({ acquired: false });
    expect(action).not.toHaveBeenCalled();
  });

  it("ignores a second tap while the first async action is in flight", async () => {
    const lock = createActionLock();
    let resolveFirst!: (value: string) => void;
    const first = withActionLock(
      lock,
      "save",
      () => new Promise<string>((resolve) => (resolveFirst = resolve)),
    );
    const duplicate = jest.fn(async () => "duplicate");
    const second = await withActionLock(lock, "save", duplicate);

    expect(second).toEqual({ acquired: false });
    expect(duplicate).not.toHaveBeenCalled();

    resolveFirst("done");
    await expect(first).resolves.toEqual({ acquired: true, value: "done" });
    expect(lock.isLocked("save")).toBe(false);
  });

  it("returns snapshots that cannot mutate the lock", () => {
    const lock = createActionLock();
    const snapshot = lock.snapshot();
    (snapshot as Set<string>).add("save");
    expect(lock.isLocked("save")).toBe(false);
  });
});
