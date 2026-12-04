import { describe, expect, it } from "vitest";
import { prisma } from "./db";

describe("Prisma + PostgreSQL foundation", () => {
  it("connects through the pg driver adapter and runs SELECT 1", async () => {
    const rows = await prisma.$queryRaw<Array<{ one: number }>>`
      SELECT 1::int AS one
    `;

    expect(rows[0]?.one).toBe(1);
  });
});
