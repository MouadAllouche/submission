import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "./db";
import { assertSafeDatabaseConnection } from "@/test/test-db";

function digest(): string {
  return randomBytes(32).toString("hex");
}

async function reject(
  promise: Promise<unknown>,
  expectedCode?: string | string[],
) {
  try {
    await promise;
  } catch (error) {
    if (expectedCode) {
      const allowed = Array.isArray(expectedCode)
        ? expectedCode
        : [expectedCode];
      expect(allowed).toContain((error as { code?: string }).code);
    }
    return error;
  }
  throw new Error("Expected the database to reject the operation, but it succeeded");
}

async function createTeam() {
  const key = randomUUID();
  return prisma.team.create({
    data: {
      name: `Team ${key.slice(0, 8)}`,
      nameKey: `team ${key.slice(0, 8)}`,
      codeDigest: digest(),
    },
  });
}

async function createStaff(role: "admin" | "business" | "marketing" | "technical") {
  return prisma.staffUser.create({
    data: {
      email: `${role}-${randomUUID()}@example.test`,
      name: `Test ${role}`,
      passwordHash: "$argon2id$placeholder",
      role,
    },
  });
}

function fileData(
  teamId: string,
  kind: "marketing" | "business" | "evidence",
  overrides: { sizeBytes?: bigint; status?: "active" | "replaced" } = {},
) {
  return {
    teamId,
    kind,
    originalFilename: `${kind}.pdf`,
    storageKey: `${teamId}/${kind}/${randomUUID()}.pdf`,
    sizeBytes: overrides.sizeBytes ?? BigInt(1024),
    sha256: digest(),
    status: overrides.status ?? ("active" as const),
  };
}

beforeEach(async () => {
  // Hard guard: refuse to truncate anything except the dedicated test DB.
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("teams and team-code digests", () => {
  it("rejects duplicate HMAC digests", async () => {
    const team = await createTeam();

    await reject(
      prisma.team.create({
        data: {
          name: "Duplicate digest team",
          nameKey: "duplicate digest team",
          codeDigest: team.codeDigest,
        },
      }),
      "P2002",
    );
  });

  it("rejects a plaintext-looking value in the digest column", async () => {
    await reject(
      prisma.team.create({
        data: { name: "Plaintext", nameKey: "plaintext", codeDigest: "ABCD-1234" },
      }),
    );

    expect(await prisma.team.count()).toBe(0);
  });
});

describe("participants and CSV check-in metadata", () => {
  it("enforces the team foreign key", async () => {
    await reject(
      prisma.participant.create({
        data: {
          teamId: randomUUID(),
          registrationId: `REG-${randomUUID()}`,
          firstName: "Ada",
          familyName: "Lovelace",
        },
      }),
      "P2003",
    );
  });

  it("preserves raw, ambiguous check-in text without parsing it", async () => {
    const team = await createTeam();
    const participant = await prisma.participant.create({
      data: {
        teamId: team.id,
        registrationId: `REG-${randomUUID()}`,
        firstName: "Ada",
        familyName: "Lovelace",
        checkinStatusRaw: "Checked In",
        checkinAtRaw: "12/3/2026",
        checkinMethodRaw: "QR code",
      },
    });

    expect(participant.checkinAtRaw).toBe("12/3/2026");
    expect(participant.checkinStatusRaw).toBe("Checked In");
  });
});

describe("submissions", () => {
  it("allows one link submission per team", async () => {
    const team = await createTeam();
    await prisma.submission.create({ data: { teamId: team.id } });

    await reject(prisma.submission.create({ data: { teamId: team.id } }), "P2002");
  });
});

describe("deliverable files and version history", () => {
  it("allows at most one active file per team and deliverable kind", async () => {
    const team = await createTeam();
    const first = await prisma.deliverableFile.create({
      data: fileData(team.id, "marketing"),
    });

    await reject(
      prisma.deliverableFile.create({ data: fileData(team.id, "marketing") }),
      "P2002",
    );

    // Replacing marks the old row replaced and publishes a new active row.
    await prisma.deliverableFile.update({
      where: { id: first.id },
      data: { status: "replaced" },
    });
    const second = await prisma.deliverableFile.create({
      data: fileData(team.id, "marketing"),
    });

    const history = await prisma.deliverableFile.findMany({
      where: { teamId: team.id, kind: "marketing" },
      orderBy: { uploadedAt: "asc" },
    });

    expect(history).toHaveLength(2);
    expect(history.map((row) => row.status)).toEqual(["replaced", "active"]);
    expect(history[1]?.id).toBe(second.id);
  });

  it("keeps active files of different kinds independent", async () => {
    const team = await createTeam();
    await prisma.deliverableFile.create({ data: fileData(team.id, "marketing") });
    await prisma.deliverableFile.create({ data: fileData(team.id, "business") });
    await prisma.deliverableFile.create({ data: fileData(team.id, "evidence") });

    expect(
      await prisma.deliverableFile.count({
        where: { teamId: team.id, status: "active" },
      }),
    ).toBe(3);
  });

  it("accepts 20,971,520 bytes and rejects 20,971,521 bytes", async () => {
    const team = await createTeam();
    const max = await prisma.deliverableFile.create({
      data: fileData(team.id, "business", { sizeBytes: BigInt(20_971_520) }),
    });
    expect(max.sizeBytes).toBe(BigInt(20_971_520));

    await reject(
      prisma.deliverableFile.create({
        data: fileData(team.id, "evidence", { sizeBytes: BigInt(20_971_521) }),
      }),
    );
  });

  it("rejects a zero-byte file", async () => {
    const team = await createTeam();
    await reject(
      prisma.deliverableFile.create({
        data: fileData(team.id, "marketing", { sizeBytes: BigInt(0) }),
      }),
    );
  });
});

describe("scores and mentor/criterion relationships", () => {
  it("stores the four criteria and totals at most 100", async () => {
    const team = await createTeam();
    const business = await createStaff("business");
    const marketing = await createStaff("marketing");
    const technical = await createStaff("technical");

    await prisma.score.create({
      data: { teamId: team.id, criterion: "business", points: 50, evaluatorId: business.id, evaluatorRole: "business" },
    });
    await prisma.score.create({
      data: { teamId: team.id, criterion: "validation", points: 5, evaluatorId: business.id, evaluatorRole: "business" },
    });
    await prisma.score.create({
      data: { teamId: team.id, criterion: "marketing", points: 20, evaluatorId: marketing.id, evaluatorRole: "marketing" },
    });
    await prisma.score.create({
      data: { teamId: team.id, criterion: "technical", points: 25, evaluatorId: technical.id, evaluatorRole: "technical" },
    });

    const total = await prisma.score.aggregate({
      where: { teamId: team.id },
      _sum: { points: true },
    });
    expect(total._sum.points).toBe(100);
  });

  it("rejects a mentor scoring another role's criterion", async () => {
    const team = await createTeam();
    const marketing = await createStaff("marketing");

    await reject(
      prisma.score.create({
        data: {
          teamId: team.id,
          criterion: "business",
          points: 10,
          evaluatorId: marketing.id,
          evaluatorRole: "marketing",
        },
      }),
    );
  });

  it("rejects a role that does not match the evaluator", async () => {
    const team = await createTeam();
    const business = await createStaff("business");

    // The composite foreign key (id, role) does not exist for business+marketing.
    await reject(
      prisma.score.create({
        data: {
          teamId: team.id,
          criterion: "business",
          points: 10,
          evaluatorId: business.id,
          evaluatorRole: "marketing",
        },
      }),
      // Prisma 7 reports a composite foreign-key mismatch as P2039 on some
      // drivers; accept the classic P2003 as well.
      ["P2003", "P2039"],
    );
  });

  it("rejects points above the criterion maximum", async () => {
    const team = await createTeam();
    const business = await createStaff("business");

    await reject(
      prisma.score.create({
        data: {
          teamId: team.id,
          criterion: "business",
          points: 51,
          evaluatorId: business.id,
          evaluatorRole: "business",
        },
      }),
    );
  });

  it("allows only one score per team and criterion", async () => {
    const team = await createTeam();
    const business = await createStaff("business");
    const otherBusiness = await createStaff("business");

    await prisma.score.create({
      data: { teamId: team.id, criterion: "business", points: 40, evaluatorId: business.id, evaluatorRole: "business" },
    });

    await reject(
      prisma.score.create({
        data: { teamId: team.id, criterion: "business", points: 45, evaluatorId: otherBusiness.id, evaluatorRole: "business" },
      }),
      "P2002",
    );
  });
});

describe("sessions", () => {
  it("requires exactly one session subject", async () => {
    const team = await createTeam();
    const staff = await createStaff("admin");

    await reject(
      prisma.session.create({
        data: {
          tokenHash: digest(),
          subjectType: "team",
          teamId: team.id,
          staffId: staff.id,
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      }),
    );

    await reject(
      prisma.session.create({
        data: {
          tokenHash: digest(),
          subjectType: "staff",
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      }),
    );

    const session = await prisma.session.create({
      data: {
        tokenHash: digest(),
        subjectType: "team",
        teamId: team.id,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    expect(session.teamId).toBe(team.id);
  });
});

describe("platform settings and audit history", () => {
  it("keeps the submission period a disabled singleton by default", async () => {
    const period = await prisma.submissionPeriod.create({ data: {} });

    expect(period.id).toBe(1);
    expect(period.activated).toBe(false);
    expect(period.timezone).toBe("Africa/Algiers");

    await reject(prisma.submissionPeriod.create({ data: { id: 2 } }));
  });

  it("requires a timestamp before rankings can be published", async () => {
    const publication = await prisma.rankingPublication.create({ data: {} });
    expect(publication.published).toBe(false);

    await reject(
      prisma.rankingPublication.update({
        where: { id: publication.id },
        data: { published: true },
      }),
    );

    const published = await prisma.rankingPublication.update({
      where: { id: publication.id },
      data: { published: true, publishedAt: new Date() },
    });
    expect(published.published).toBe(true);
  });

  it("records import runs and audit entries against real staff users", async () => {
    const admin = await createStaff("admin");
    const run = await prisma.importRun.create({
      data: { adminId: admin.id, fileSha256: digest(), counts: { teams: 2 } },
    });
    expect(run.counts).toEqual({ teams: 2 });

    const entry = await prisma.auditLog.create({
      data: {
        actorType: "staff",
        actorId: admin.id,
        action: "team.code.reset",
        target: randomUUID(),
        meta: { reason: "synthetic test" },
      },
    });
    expect(entry.actorType).toBe("staff");
  });
});

describe("GitHub verification and webhook deduplication", () => {
  it("uses the delivery id as the idempotency key", async () => {
    const team = await createTeam();
    const deliveryId = randomUUID();

    await prisma.githubDelivery.create({
      data: { deliveryId, teamId: team.id },
    });
    await reject(
      prisma.githubDelivery.create({ data: { deliveryId, teamId: team.id } }),
      "P2002",
    );
  });

  it("stores verification status per team", async () => {
    const team = await createTeam();
    const check = await prisma.githubCheck.create({
      data: { teamId: team.id, status: "verified", initialSha: "a".repeat(40) },
    });

    expect(check.status).toBe("verified");
  });
});
