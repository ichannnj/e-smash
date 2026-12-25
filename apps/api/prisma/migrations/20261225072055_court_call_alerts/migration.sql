-- AlterEnum
ALTER TYPE "MatchStatus" ADD VALUE 'COURT_CALL';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "callAttempt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "callDeadline" TIMESTAMP(3),
ADD COLUMN     "nearEndAlertSentAt" TIMESTAMP(3),
ADD COLUMN     "nearEndAlertedSet" INTEGER;

-- AlterTable
ALTER TABLE "MatchPlayer" ADD COLUMN     "lockedInAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "requireCourtCheckIn" BOOLEAN NOT NULL DEFAULT true;
