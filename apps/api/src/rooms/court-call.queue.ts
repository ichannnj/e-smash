import { Injectable } from "@nestjs/common";
import { JobQueueService } from "../redis/job-queue.service";

export interface CourtCallJobData {
  matchId: string;
  callAttempt: number;
}

const COURT_CALL_JOB = "court-call-timeout";

export function courtCallJobId(matchId: string, callAttempt: number): string {
  return `court-call-${matchId}-${callAttempt}`;
}

/** Versioned BullMQ delayed timers for Court Call readiness windows. */
@Injectable()
export class CourtCallQueue {
  constructor(private readonly jobQueue: JobQueueService) {}

  registerHandler(handler: (matchId: string, callAttempt: number) => Promise<void>): void {
    this.jobQueue.registerHandler<CourtCallJobData>(COURT_CALL_JOB, async (job) => {
      await handler(job.data.matchId, job.data.callAttempt);
    });
  }

  async scheduleCourtCall(matchId: string, callAttempt: number, delayMs = 60_000): Promise<void> {
    const jobId = courtCallJobId(matchId, callAttempt);
    await this.jobQueue.enqueue<CourtCallJobData>(
      COURT_CALL_JOB,
      { matchId, callAttempt },
      {
        jobId,
        delay: Math.max(0, delayMs),
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  async cancelCourtCall(matchId: string, callAttempt: number): Promise<void> {
    await this.jobQueue.cancel(courtCallJobId(matchId, callAttempt));
  }
}
