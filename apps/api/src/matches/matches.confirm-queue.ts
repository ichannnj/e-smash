import { Injectable } from "@nestjs/common";
import { JobQueueService } from "../redis/job-queue.service";

export interface MatchConfirmJobData {
  matchId: string;
}

const MATCH_CONFIRM_JOB = "match-confirm";

@Injectable()
export class MatchesConfirmQueue {
  constructor(private readonly jobQueue: JobQueueService) {}

  registerHandler(handler: (matchId: string) => Promise<void>): void {
    this.jobQueue.registerHandler<MatchConfirmJobData>(MATCH_CONFIRM_JOB, async (job) => {
      await handler(job.data.matchId);
    });
  }

  async scheduleAutoConfirm(matchId: string, delayMs = 60_000): Promise<void> {
    const jobId = `confirm-${matchId}`;
    await this.jobQueue.cancel(jobId);
    await this.jobQueue.enqueue<MatchConfirmJobData>(
      MATCH_CONFIRM_JOB,
      { matchId },
      {
        jobId,
        delay: delayMs,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  async cancelAutoConfirm(matchId: string): Promise<void> {
    await this.jobQueue.cancel(`confirm-${matchId}`);
  }
}
