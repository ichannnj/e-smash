import { ParticipantQueueStatus, PrismaClient, SkillTier } from "@prisma/client";

const prisma = new PrismaClient();

function parseEnvironmentArg(argv: string[]): string {
  const idx = argv.indexOf("--environment");
  const envArg = idx !== -1 ? argv[idx + 1] : undefined;
  if (envArg) {
    return envArg.trim().toLowerCase();
  }
  return (process.env.SEED_ENV ?? process.env.NODE_ENV ?? "development").toLowerCase();
}

async function seedStaging(): Promise<void> {
  const qaPlayers = [
    {
      supabaseAuthId: "qa-auth-host",
      username: "qa_host",
      displayName: "QA Host",
      skillTier: SkillTier.ADVANCED,
      singlesRating: 1600,
      doublesRating: 1650,
    },
    {
      supabaseAuthId: "qa-auth-player-1",
      username: "qa_player1",
      displayName: "QA Player 1",
      skillTier: SkillTier.INTERMEDIATE,
      singlesRating: 1400,
      doublesRating: 1420,
    },
    {
      supabaseAuthId: "qa-auth-player-2",
      username: "qa_player2",
      displayName: "QA Player 2",
      skillTier: SkillTier.INTERMEDIATE,
      singlesRating: 1380,
      doublesRating: 1410,
    },
    {
      supabaseAuthId: "qa-auth-player-3",
      username: "qa_player3",
      displayName: "QA Player 3",
      skillTier: SkillTier.BEGINNER,
      singlesRating: 1200,
      doublesRating: 1220,
    },
  ];

  const users = [];
  for (const player of qaPlayers) {
    const user = await prisma.user.upsert({
      where: { username: player.username },
      update: {
        displayName: player.displayName,
        skillTier: player.skillTier,
      },
      create: player,
    });
    users.push(user);
  }

  const host = users[0];
  if (!host) {
    throw new Error("QA host user could not be seeded");
  }

  const club = await prisma.club.upsert({
    where: { inviteCode: "QACLUB" },
    update: { name: "ESmash QA Club" },
    create: {
      name: "ESmash QA Club",
      inviteCode: "QACLUB",
      visibility: "PUBLIC",
      createdByUserId: host.id,
      members: {
        create: {
          userId: host.id,
          role: "OWNER",
          status: "ACTIVE",
        },
      },
    },
  });

  const room = await prisma.room.upsert({
    where: { code: "QAROOM" },
    update: { name: "Staging QA Court" },
    create: {
      code: "QAROOM",
      name: "Staging QA Court",
      visibility: "PUBLIC",
      status: "OPEN",
      isRanked: true,
      clubId: club.id,
      hostUserId: host.id,
      courts: {
        create: [
          { label: "Court 1", sortOrder: 1 },
          { label: "Court 2", sortOrder: 2 },
        ],
      },
      participants: {
        create: users.map((u, idx) => ({
          userId: u.id,
          role: idx === 0 ? "HOST_QM" : "PLAYER",
          queueStatus: ParticipantQueueStatus.WAITING,
        })),
      },
    },
  });

  console.log(
    `[seed:staging] Upserted ${users.length} QA users, club ${club.inviteCode}, room ${room.code}.`,
  );
}

async function main(): Promise<void> {
  const env = parseEnvironmentArg(process.argv.slice(2));

  if (env === "staging" || env === "development" || env === "dev") {
    await seedStaging();
    return;
  }

  // pre-production & production must never receive synthetic demo users or rooms.
  console.log(`[seed:${env}] Skipping synthetic QA fixtures (production-like environment).`);
}

main()
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
