import type { Job } from "bullmq";
import { JobQueueService } from "./job-queue.service";

interface MockQueue {
  add: jest.Mock;
  getJob: jest.Mock;
  getJobCounts: jest.Mock;
  close: jest.Mock;
  on: jest.Mock;
}

interface MockWorker {
  run: jest.Mock;
  resume: jest.Mock;
  pause: jest.Mock;
  close: jest.Mock;
  isRunning: jest.Mock;
  isPaused: jest.Mock;
  on: jest.Mock;
}

let mockQueue: MockQueue;
let mockWorker: MockWorker;
let workerProcessor: ((job: Job) => Promise<void>) | null = null;
let workerListeners: Map<string, () => void>;

jest.mock("bullmq", () => ({
  Queue: jest.fn().mockImplementation(() => mockQueue),
  Worker: jest.fn().mockImplementation((_name: string, processor: (job: Job) => Promise<void>) => {
    workerProcessor = processor;
    return mockWorker;
  }),
}));

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("JobQueueService", () => {
  const originalSleepMs = process.env.BULLMQ_IDLE_SLEEP_MS;

  beforeEach(() => {
    jest.useFakeTimers();
    process.env.BULLMQ_IDLE_SLEEP_MS = "500";
    workerProcessor = null;
    workerListeners = new Map();

    let running = false;
    let paused = false;

    mockQueue = {
      add: jest.fn().mockResolvedValue({ id: "job-1" }),
      getJob: jest.fn().mockResolvedValue(null),
      getJobCounts: jest.fn().mockResolvedValue({
        wait: 0,
        active: 0,
        delayed: 0,
        prioritized: 0,
      }),
      close: jest.fn().mockResolvedValue(undefined),
      on: jest.fn(),
    };

    mockWorker = {
      run: jest.fn().mockImplementation(() => {
        running = true;
        paused = false;
        return new Promise<void>(() => undefined);
      }),
      resume: jest.fn().mockImplementation(async () => {
        paused = false;
      }),
      pause: jest.fn().mockImplementation(async () => {
        paused = true;
      }),
      close: jest.fn().mockResolvedValue(undefined),
      isRunning: jest.fn().mockImplementation(() => running),
      isPaused: jest.fn().mockImplementation(() => paused),
      on: jest.fn().mockImplementation((event: string, cb: () => void) => {
        workerListeners.set(event, cb);
      }),
    };
  });

  afterEach(() => {
    jest.useRealTimers();
    if (originalSleepMs === undefined) {
      delete process.env.BULLMQ_IDLE_SLEEP_MS;
    } else {
      process.env.BULLMQ_IDLE_SLEEP_MS = originalSleepMs;
    }
  });

  it("stays asleep on bootstrap when no pending jobs exist", async () => {
    const service = new JobQueueService();
    await service.onApplicationBootstrap();

    expect(mockQueue.getJobCounts).toHaveBeenCalledWith("wait", "active", "delayed", "prioritized");
    expect(mockWorker.run).not.toHaveBeenCalled();
    await service.onModuleDestroy();
  });

  it("wakes worker on bootstrap when pending or delayed jobs exist", async () => {
    mockQueue.getJobCounts.mockResolvedValueOnce({
      wait: 0,
      active: 0,
      delayed: 2,
      prioritized: 0,
    });
    const service = new JobQueueService();
    await service.onApplicationBootstrap();

    expect(mockWorker.run).toHaveBeenCalledTimes(1);
    await service.onModuleDestroy();
  });

  it("enqueues, wakes worker, dispatches handler, and auto-pauses when drained", async () => {
    const service = new JobQueueService();
    const handler = jest.fn().mockResolvedValue(undefined);
    const wakePublisher = jest.fn().mockResolvedValue(undefined);
    service.registerHandler("match-confirm", handler);
    service.setWakePublisher(wakePublisher);

    await service.enqueue("match-confirm", { matchId: "m1" }, { jobId: "confirm-m1", delay: 100 });
    expect(mockQueue.add).toHaveBeenCalledWith(
      "match-confirm",
      { matchId: "m1" },
      { jobId: "confirm-m1", delay: 100 },
    );
    expect(mockWorker.run).toHaveBeenCalledTimes(1);
    expect(wakePublisher).toHaveBeenCalledTimes(1);

    await workerProcessor?.({
      name: "match-confirm",
      id: "confirm-m1",
      data: { matchId: "m1" },
    } as Job);
    expect(handler).toHaveBeenCalledTimes(1);

    workerListeners.get("drained")?.();
    jest.advanceTimersByTime(500);
    await flushMicrotasks();

    expect(mockWorker.pause).toHaveBeenCalledWith(true);

    // Enqueueing again resumes the paused worker instead of calling run() again.
    await service.enqueue("match-confirm", { matchId: "m2" });
    expect(mockWorker.resume).toHaveBeenCalledTimes(1);
    expect(mockWorker.run).toHaveBeenCalledTimes(1);

    await service.onModuleDestroy();
  });

  it("keeps worker awake while delayed jobs remain pending", async () => {
    const service = new JobQueueService();
    await service.enqueue(
      "court-call-timeout",
      { matchId: "m1", callAttempt: 1 },
      { delay: 60_000 },
    );

    mockQueue.getJobCounts.mockResolvedValue({
      wait: 0,
      active: 0,
      delayed: 1,
      prioritized: 0,
    });

    workerListeners.get("drained")?.();
    jest.advanceTimersByTime(500);
    await flushMicrotasks();

    expect(mockWorker.pause).not.toHaveBeenCalled();

    // Once delayed count hits 0 and timer fires, worker pauses.
    mockQueue.getJobCounts.mockResolvedValue({
      wait: 0,
      active: 0,
      delayed: 0,
      prioritized: 0,
    });
    jest.advanceTimersByTime(500);
    await flushMicrotasks();

    expect(mockWorker.pause).toHaveBeenCalledWith(true);
    await service.onModuleDestroy();
  });

  it("aborts auto-pause if a new job is enqueued while getJobCounts is in flight", async () => {
    const service = new JobQueueService();
    await service.enqueue("push-send", { userId: "u1" });

    let resolveCounts!: (value: Record<string, number>) => void;
    mockQueue.getJobCounts.mockReturnValueOnce(
      new Promise<Record<string, number>>((resolve) => {
        resolveCounts = resolve;
      }),
    );

    workerListeners.get("drained")?.();
    jest.advanceTimersByTime(500);
    await flushMicrotasks();

    // Enqueue a new job before getJobCounts resolves.
    await service.enqueue("push-send", { userId: "u2" });
    resolveCounts({ wait: 0, active: 0, delayed: 0, prioritized: 0 });
    await flushMicrotasks();

    expect(mockWorker.pause).not.toHaveBeenCalled();
    await service.onModuleDestroy();
  });
});
