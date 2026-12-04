import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export async function logAuditEvent(event: {
  actorType: "team" | "staff" | "system";
  actorId?: string | null;
  action: string;
  target?: string | null;
  meta?: Prisma.InputJsonValue;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorType: event.actorType,
      actorId: event.actorId ?? null,
      action: event.action,
      target: event.target ?? null,
      meta: event.meta,
    },
  });
}
