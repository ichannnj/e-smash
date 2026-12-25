import { useCallback, useEffect, useRef, useState } from "react";

export interface ActionLock {
  isLocked(key: string): boolean;
  tryAcquire(key: string): boolean;
  release(key: string): void;
  clear(): void;
  snapshot(): ReadonlySet<string>;
}

export function createActionLock(): ActionLock {
  const locked = new Set<string>();

  return {
    isLocked: (key) => locked.has(key),
    tryAcquire: (key) => {
      if (locked.has(key)) return false;
      locked.add(key);
      return true;
    },
    release: (key) => {
      locked.delete(key);
    },
    clear: () => {
      locked.clear();
    },
    snapshot: () => new Set(locked),
  };
}

export type LockedResult<T> = { acquired: false } | { acquired: true; value: T };

export async function withActionLock<T>(
  lock: ActionLock,
  key: string,
  action: () => Promise<T>,
): Promise<LockedResult<T>> {
  if (!lock.tryAcquire(key)) return { acquired: false };
  try {
    return { acquired: true, value: await action() };
  } finally {
    lock.release(key);
  }
}

export function usePendingAction() {
  const lockRef = useRef<ActionLock | null>(null);
  if (!lockRef.current) lockRef.current = createActionLock();
  const mountedRef = useRef(true);
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const sync = useCallback((lock: ActionLock) => {
    if (mountedRef.current) setPending(lock.snapshot());
  }, []);

  const run = useCallback(
    async <T>(key: string, action: () => Promise<T>): Promise<T | undefined> => {
      const lock = lockRef.current!;
      if (!lock.tryAcquire(key)) return undefined;
      sync(lock);
      try {
        return await action();
      } finally {
        lock.release(key);
        sync(lock);
      }
    },
    [sync],
  );

  const isPending = useCallback((key: string) => pending.has(key), [pending]);

  const reset = useCallback(() => {
    const lock = lockRef.current!;
    lock.clear();
    sync(lock);
  }, [sync]);

  return { isPending, pending, run, reset };
}
