import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { Queue, Worker, type ConnectionOptions, type Job, type JobsOptions } from "bullmq";
import { buildRedisConnectionOptions } from "./redis-connection";

export const ESMASH_JOBS_QUEUE = "esmash-jobs";
export const JOB_WAKE_CHANNEL = "esmash:jobs:wake";

const DEFAULT_IDLE_SLEEP_MS = 10_000;
const WORKER_CONCURRENCY = 5;
const WORKER_DRAIN_DELAY_SECONDS = 15;
const WORKER_STALLED_INTERVAL_MS = 120_000;
const WORKER_LOCK_DURATION_MS = 30_000;

export type JobHandler<T = unknown> = (job: Job<T>) => Promise<void>;

/**
 * Consolidated on-demand BullMQ queue and worker.
 *
 * Keeps the worker paused locally when no jobs exist in wait/active/delayed/prioritized
 * so idle pods issue zero BZPOPMIN / EVALSHA polling commands against Redis.
 */
@Injectable()
export class JobQueueService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(JobQueueService.name);
  private readonly queue: Queue;
  private readonly worker: Worker;
  private readonly handlers = new Map<string, JobHandler<unknown>>();
  private readonly idleSleepMs: number;
  private idleTimer: NodeJS.Timeout | null = null;
  private enqueueEpoch = 0;
  private destroying = false;
  private transitionChain: Promise<void> = Promise.resolve();
  private wakePublisher: (() => Promise<void>) | null = null;

  constructor() {
    const parsedSleep = Number(process.env.BULLMQ_IDLE_SLEEP_MS ?? DEFAULT_IDLE_SLEEP_MS);
    this.idleSleepMs =
      Number.isFinite(parsedSleep) && parsedSleep >= 0 ? parsedSleep : DEFAULT_IDLE_SLEEP_MS;

    const queueConnection = buildRedisConnectionOptions() as ConnectionOptions;
    const workerConnection = buildRedisConnectionOptions({
      maxRetriesPerRequest: null,
    }) as ConnectionOptions;

    this.queue = new Queue(ESMASH_JOBS_QUEUE, { connection: queueConnection });
    this.queue.on("error", (error) => {
      this.logger.warn(`BullMQ queue error: ${error.message}`);
    });

    this.worker = new Worker(ESMASH_JOBS_QUEUE, (job) => this.dispatch(job), {
      connection: workerConnection,
      autorun: false,
      concurrency: WORKER_CONCURRENCY,
      drainDelay: WORKER_DRAIN_DELAY_SECONDS,
      stalledInterval: WORKER_STALLED_INTERVAL_MS,
      lockDuration: WORKER_LOCK_DURATION_MS,
    });
    this.worker.on("error", (error) => {
      this.logger.warn(`BullMQ worker error: ${error.message}`);
    });
    this.worker.on("drained", () => this.scheduleIdleSleep());
    this.worker.on("completed", () => this.scheduleIdleSleep());
    this.worker.on("failed", () => this.scheduleIdleSleep());
  }

  registerHandler<T>(jobName: string, handler: JobHandler<T>): void {
    this.handlers.set(jobName, handler as JobHandler<unknown>);
  }

  setWakePublisher(publisher: (() => Promise<void>) | null): void {
    this.wakePublisher = publisher;
  }

  async onApplicationBootstrap(): Promise<void> {
    if (this.destroying) return;
    try {
      const pending = await this.countPendingJobs();
      if (pending > 0) {
        this.logger.log(`Recovering ${pending} pending job(s); waking worker`);
        await this.wake();
      }
    } catch (error) {
      this.logger.warn(
        `Startup job recovery check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async enqueue<T>(jobName: string, data: T, opts?: JobsOptions): Promise<void> {
    this.enqueueEpoch += 1;
    this.clearIdleTimer();
    await this.queue.add(jobName, data, opts);
    await this.wake();
    if (this.wakePublisher) {
      await this.wakePublisher().catch((error) => {
        this.logger.warn(
          `Failed to publish job wake signal: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }
  }

  async cancel(jobId: string): Promise<void> {
    try {
      const existing = await this.queue.getJob(jobId);
      if (!existing) return;
      const state = await existing.getState();
      if (state === "active" || state === "completed" || state === "failed") return;
      await existing.remove();
    } catch (error) {
      this.logger.warn(
        `Unable to remove job ${jobId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.scheduleIdleSleep();
    }
  }

  async wake(): Promise<void> {
    if (this.destroying) return;
    this.clearIdleTimer();
    await this.enqueueTransition(async () => {
      if (this.destroying) return;
      if (!this.worker.isRunning()) {
        // Worker.run() resolves only when the worker exits/closes, so start it detached.
        void this.worker.run().catch((error) => {
          this.logger.warn(
            `BullMQ worker run exited with error: ${error instanceof Error ? error.message : String(error)}`,
          );
        });
      } else if (this.worker.isPaused()) {
        await this.worker.resume();
      }
    });
  }

  scheduleIdleSleep(): void {
    if (this.destroying || !this.worker.isRunning() || this.worker.isPaused()) {
      return;
    }
    this.clearIdleTimer();
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      void this.tryPauseIfIdle();
    }, this.idleSleepMs);
    this.idleTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    this.destroying = true;
    this.clearIdleTimer();
    await this.transitionChain;
    await this.worker.close();
    await this.queue.close();
  }

  private async dispatch(job: Job): Promise<void> {
    const handler = this.handlers.get(job.name);
    if (!handler) {
      this.logger.warn(`No handler registered for job "${job.name}" (${job.id ?? "no-id"})`);
      return;
    }
    await handler(job);
  }

  private async countPendingJobs(): Promise<number> {
    const counts = await this.queue.getJobCounts("wait", "active", "delayed", "prioritized");
    return (
      (counts.wait ?? 0) + (counts.active ?? 0) + (counts.delayed ?? 0) + (counts.prioritized ?? 0)
    );
  }

  private async tryPauseIfIdle(): Promise<void> {
    if (this.destroying || !this.worker.isRunning() || this.worker.isPaused()) {
      return;
    }
    const epochBeforeCheck = this.enqueueEpoch;
    let pending: number;
    try {
      pending = await this.countPendingJobs();
    } catch (error) {
      this.logger.warn(
        `Idle sleep check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }

    await this.enqueueTransition(async () => {
      if (
        this.destroying ||
        !this.worker.isRunning() ||
        this.worker.isPaused() ||
        this.enqueueEpoch !== epochBeforeCheck
      ) {
        return;
      }
      if (pending === 0) {
        await this.worker.pause(true);
      } else {
        this.scheduleIdleSleep();
      }
    });
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private enqueueTransition(fn: () => Promise<void>): Promise<void> {
    const next = this.transitionChain.then(fn, fn);
    this.transitionChain = next.catch(() => undefined);
    return next;
  }
}
