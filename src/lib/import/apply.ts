import { prisma } from "@/lib/db";
import type { ImportPreview } from "./csv";

export type ImportApplyResult = {
  importRunId: string;
  createdTeams: number;
  updatedTeams: number;
  unchangedTeams: number;
  createdParticipants: number;
  updatedParticipants: number;
  unchangedParticipants: number;
  totalRows: number;
};

export async function applyImportPreview(params: {
  adminId: string;
  preview: ImportPreview;
}): Promise<ImportApplyResult> {
  const { adminId, preview } = params;
  if (!preview.ok) {
    throw new Error("Cannot apply an import preview that has errors.");
  }

  return prisma.$transaction(async (tx) => {
    let createdTeams = 0;
    let updatedTeams = 0;
    let unchangedTeams = 0;
    let createdParticipants = 0;
    let updatedParticipants = 0;
    let unchangedParticipants = 0;

    // Group rows by team digest.
    const teamGroups = new Map<string, typeof preview._rows>();
    for (const row of preview._rows) {
      const group = teamGroups.get(row.teamCodeDigest) ?? [];
      group.push(row);
      teamGroups.set(row.teamCodeDigest, group);
    }

    const teamIdByDigest = new Map<string, string>();

    for (const [digest, rows] of teamGroups) {
      const first = rows[0];
      if (!first) continue;
      const existingByDigest = await tx.team.findUnique({ where: { codeDigest: digest } });
      const existingByName = await tx.team.findFirst({ where: { nameKey: first.teamNameKey } });

      let teamId: string;
      if (existingByDigest) {
        teamId = existingByDigest.id;
        if (existingByDigest.name !== first.teamName || existingByDigest.nameKey !== first.teamNameKey) {
          await tx.team.update({
            where: { id: existingByDigest.id },
            data: { name: first.teamName, nameKey: first.teamNameKey },
          });
          updatedTeams++;
        } else {
          unchangedTeams++;
        }
      } else if (existingByName) {
        // Code rotation: same team name key, new digest.
        // Guard: do not silently reassign if the name belongs to a different team than expected.
        if (existingByName.codeDigest === digest) {
          teamId = existingByName.id;
          unchangedTeams++;
        } else {
          const updated = await tx.team.update({
            where: { id: existingByName.id },
            data: { codeDigest: digest, name: first.teamName, nameKey: first.teamNameKey },
          });
          // Invalidate sessions on code rotation.
          await tx.session.deleteMany({ where: { teamId: updated.id } });
          teamId = updated.id;
          updatedTeams++;
        }
      } else {
        const created = await tx.team.create({
          data: {
            name: first.teamName,
            nameKey: first.teamNameKey,
            codeDigest: digest,
          },
        });
        teamId = created.id;
        createdTeams++;
      }

      teamIdByDigest.set(digest, teamId);
    }

    for (const row of preview._rows) {
      const teamId = teamIdByDigest.get(row.teamCodeDigest);
      if (!teamId) throw new Error("Import integrity error: missing team for row.");

      const existing = await tx.participant.findUnique({ where: { registrationId: row.registrationId } });
      if (!existing) {
        await tx.participant.create({
          data: {
            registrationId: row.registrationId,
            firstName: row.firstName,
            familyName: row.familyName,
            teamId,
            checkinStatusRaw: row.checkedIn,
            checkinAtRaw: row.checkedInAtRaw,
            checkinMethodRaw: row.checkinMethodRaw,
          },
        });
        createdParticipants++;
        continue;
      }

      // Safety: never silently reassign.
      if (existing.teamId !== teamId) {
        throw new Error("Import conflict: participant reassignment is not allowed.");
      }

      const same =
        existing.firstName === row.firstName &&
        existing.familyName === row.familyName &&
        (existing.checkinStatusRaw ?? "") === row.checkedIn &&
        (existing.checkinAtRaw ?? "") === row.checkedInAtRaw &&
        (existing.checkinMethodRaw ?? "") === row.checkinMethodRaw;

      if (same) {
        unchangedParticipants++;
      } else {
        await tx.participant.update({
          where: { id: existing.id },
          data: {
            firstName: row.firstName,
            familyName: row.familyName,
            checkinStatusRaw: row.checkedIn,
            checkinAtRaw: row.checkedInAtRaw,
            checkinMethodRaw: row.checkinMethodRaw,
          },
        });
        updatedParticipants++;
      }
    }

    const counts = {
      fileSha256: preview.fileSha256,
      totalRows: preview.totalRows,
      createdTeams,
      updatedTeams,
      unchangedTeams,
      createdParticipants,
      updatedParticipants,
      unchangedParticipants,
    };

    const run = await tx.importRun.create({
      data: {
        adminId,
        fileSha256: preview.fileSha256,
        counts,
      },
    });

    await tx.auditLog.create({
      data: {
        actorType: "staff",
        actorId: adminId,
        action: "admin.csv_import",
        target: run.id,
        meta: counts,
      },
    });

    return {
      importRunId: run.id,
      createdTeams,
      updatedTeams,
      unchangedTeams,
      createdParticipants,
      updatedParticipants,
      unchangedParticipants,
      totalRows: preview.totalRows,
    };
  });
}
