import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "@/lib/db";
import { assertSafeDatabaseConnection } from "@/test/test-db";
import { hashPassword } from "@/lib/auth/password";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { POST as uploadRoute } from "@/app/api/team/files/[kind]/route";
import { PUT as linksRoute } from "@/app/api/team/submission/links/route";
import { GET as downloadRoute } from "@/app/api/files/[id]/route";
import { validatePdfFile } from "./pdf";
import { validateGithubRepoUrl, validateHttpUrl, getTeamSubmissionStatus } from "./submission-service";
import { MAX_PDF_BYTES } from "./constants";

const MINIMAL_PDF = Buffer.from(`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << >> >>
endobj
4 0 obj
<< /Length 44 >>
stream
BT /F1 12 Tf 72 72 Td (Hello) Tj ET
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000010 00000 n 
0000000062 00000 n 
0000000119 00000 n 
0000000210 00000 n 
trailer
<< /Root 1 0 R /Size 5 >>
startxref
304
%%EOF
`);

function makePdfOfSize(size: number): Buffer {
  if (size < MINIMAL_PDF.length) return Buffer.alloc(size, 0x20);
  const padLen = size - MINIMAL_PDF.length;
  const pad = Buffer.concat([Buffer.from("\n% "), Buffer.alloc(Math.max(0, padLen - 3), 0x41)]);
  return Buffer.concat([MINIMAL_PDF, pad]).subarray(0, size);
}

const ENCRYPTED_PDF = Buffer.from(`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] >>
endobj
4 0 obj
<< /Filter /Standard /V 1 /R 2 /O <00112233445566778899aabbccddeeff> /U <00112233445566778899aabbccddeeff> /P -4 >>
endobj
xref
0 5
0000000000 65535 f 
0000000010 00000 n 
0000000062 00000 n 
0000000119 00000 n 
0000000197 00000 n 
trailer
<< /Root 1 0 R /Encrypt 4 0 R /Size 5 >>
startxref
360
%%EOF
`);

function cookie(token: string) {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

async function createTeam(name: string) {
  const { createHash } = await import("node:crypto");
  return prisma.team.create({
    data: {
      name,
      nameKey: name.toLowerCase(),
      codeDigest: createHash("sha256").update(`test:${name}`).digest("hex"),
    },
  });
}

async function createStaff(role: "admin" | "business" | "marketing" | "technical") {
  return prisma.staffUser.create({
    data: { email: `${role}-${Math.random()}@example.test`, name: role, passwordHash: await hashPassword("Password123!"), role, active: true },
  });
}

async function setPeriod(state: "not_configured" | "not_activated" | "upcoming" | "open" | "closed") {
  const now = Date.now();
  const hour = 3600_000;
  const data = (() => {
    switch (state) {
      case "not_configured": return { opensAt: null, closesAt: null, activated: false };
      case "not_activated": return { opensAt: new Date(now - hour), closesAt: new Date(now + hour), activated: false };
      case "upcoming": return { opensAt: new Date(now + hour), closesAt: new Date(now + 2 * hour), activated: true };
      case "open": return { opensAt: new Date(now - hour), closesAt: new Date(now + hour), activated: true };
      case "closed": return { opensAt: new Date(now - 2 * hour), closesAt: new Date(now - hour), activated: true };
    }
  })();
  await prisma.submissionPeriod.upsert({
    where: { id: 1 },
    update: { ...data, timezone: "Africa/Algiers" },
    create: { id: 1, ...data, timezone: "Africa/Algiers" },
  });
}

function postUpload(kind: string, token: string, body: Uint8Array, filename = "doc.pdf") {
  return new NextRequest(`http://localhost:3000/api/team/files/${kind}`, {
    method: "POST",
    headers: {
      cookie: cookie(token),
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
      "content-type": "application/pdf",
      "x-filename": filename,
    },
    body: body as unknown as BodyInit,
  });
}

let uploadDir = "";

beforeEach(async () => {
  process.env.TEAM_CODE_HMAC_KEY = "test-team-code-hmac-key";
  process.env.SESSION_SECRET = "test-session-secret";
  uploadDir = await mkdtemp(path.join(tmpdir(), "kodikos-upload-"));
  process.env.UPLOAD_DIR = uploadDir;
  await assertSafeDatabaseConnection(async (sql) => prisma.$queryRawUnsafe(sql));
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_log", "import_runs", "github_deliveries", "github_checks", "scores", "ranking_publication", "submission_period", "deliverable_files", "submissions", "sessions", "participants", "teams", "staff_users" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  if (uploadDir) await rm(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe("URL validation", () => {
  it("validates github and http(s) urls", () => {
    expect(validateGithubRepoUrl("https://github.com/owner/repo")).toBeNull();
    expect(validateGithubRepoUrl("https://example.com/owner/repo")).toContain("github.com");
    expect(validateGithubRepoUrl("ftp://github.com/owner/repo")).toContain("http");
    expect(validateHttpUrl("https://figma.com/file/abc", "Design system / UI-UX URL")).toBeNull();
    expect(validateHttpUrl("javascript:alert(1)", "Design system / UI-UX URL")).toContain("http");
  });
});

describe("PDF validation", () => {
  it("accepts a valid small PDF", async () => {
    const file = path.join(uploadDir, "ok.pdf");
    await writeFile(file, MINIMAL_PDF);
    const res = await validatePdfFile(file);
    expect(res.ok).toBe(true);
  });

  it("rejects empty, fake, truncated, and corrupted files", async () => {
    const empty = path.join(uploadDir, "empty.pdf");
    await writeFile(empty, Buffer.alloc(0));
    expect((await validatePdfFile(empty)).ok).toBe(false);

    const fake = path.join(uploadDir, "fake.pdf");
    await writeFile(fake, Buffer.from("not a pdf"));
    expect((await validatePdfFile(fake)).ok).toBe(false);

    const truncated = path.join(uploadDir, "trunc.pdf");
    await writeFile(truncated, MINIMAL_PDF.subarray(0, MINIMAL_PDF.length - 20));
    expect((await validatePdfFile(truncated)).ok).toBe(false);

    const corrupted = path.join(uploadDir, "corrupt.pdf");
    const corrupt = Buffer.from(MINIMAL_PDF);
    corrupt.fill(0x00, 100, 150);
    await writeFile(corrupted, corrupt);
    expect((await validatePdfFile(corrupted)).ok).toBe(false);
  });

  it("rejects encrypted PDFs", async () => {
    const file = path.join(uploadDir, "enc.pdf");
    await writeFile(file, ENCRYPTED_PDF);
    const res = await validatePdfFile(file);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.toLowerCase()).toContain("encrypted");
  });
});
describe("team link submission", () => {
  it("saves and updates links for the authenticated team during open period", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const res = await linksRoute(new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(session.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" }),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.githubUrl).toBe("https://github.com/example/repo");

    const res2 = await linksRoute(new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(session.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "https://github.com/example/repo2", designUrl: "https://figma.com/file/def" }),
    }));
    expect(res2.status).toBe(200);
    const status = await getTeamSubmissionStatus(team.id);
    expect(status.githubUrl).toBe("https://github.com/example/repo2");
    expect(status.designUrl).toBe("https://figma.com/file/def");
  });

  it("rejects unsafe/invalid URLs and unauthenticated/staff updates", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const bad = await linksRoute(new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(session.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "javascript:alert(1)", designUrl: "https://figma.com/file/abc" }),
    }));
    expect(bad.status).toBe(400);

    const unauth = await linksRoute(new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" }),
    }));
    expect(unauth.status).toBe(401);

    const staff = await createStaff("admin");
    const staffSession = await createSession({ type: "staff", staffId: staff.id, role: "admin" });
    const staffRes = await linksRoute(new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(staffSession.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" }),
    }));
    expect(staffRes.status).toBe(403);
  });
});

describe("PDF upload route", () => {
  it("uploads all three PDF types for authenticated team", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    for (const kind of ["marketing", "business", "evidence"] as const) {
      const res = await uploadRoute(postUpload(kind, session.token, MINIMAL_PDF, `${kind}.pdf`), { params: Promise.resolve({ kind }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.ok).toBe(true);
      expect(data.file.kind).toBe(kind);
      expect(data.file.sizeBytes).toBe(MINIMAL_PDF.length);
    }

    const status = await getTeamSubmissionStatus(team.id);
    expect(status.files.marketing?.originalFilename).toBe("marketing.pdf");
    expect(status.files.business?.originalFilename).toBe("business.pdf");
    expect(status.files.evidence?.originalFilename).toBe("evidence.pdf");
  });

  it("enforces exact 20 MiB boundary (accept equal, reject over)", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const exact = makePdfOfSize(MAX_PDF_BYTES);
    const ok = await uploadRoute(postUpload("marketing", session.token, exact, "exact.pdf"), { params: Promise.resolve({ kind: "marketing" }) });
    expect(ok.status).toBe(200);

    const over = new Uint8Array(MAX_PDF_BYTES + 1);
    over.set(MINIMAL_PDF);
    const tooBig = await uploadRoute(postUpload("business", session.token, over, "big.pdf"), { params: Promise.resolve({ kind: "business" }) });
    expect(tooBig.status).toBe(413);
  });

  it("rejects empty, fake, truncated, and encrypted PDFs", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const cases = [
      { name: "empty.pdf", bytes: new Uint8Array() },
      { name: "fake.pdf", bytes: Buffer.from("not a pdf") },
      { name: "trunc.pdf", bytes: MINIMAL_PDF.subarray(0, MINIMAL_PDF.length - 20) },
      { name: "enc.pdf", bytes: ENCRYPTED_PDF },
    ];

    for (const c of cases) {
      const res = await uploadRoute(postUpload("marketing", session.token, c.bytes, c.name), { params: Promise.resolve({ kind: "marketing" }) });
      expect(res.status).toBe(400);
    }

    const status = await getTeamSubmissionStatus(team.id);
    expect(status.files.marketing).toBeNull();
  });

  it("rejects unauthenticated and staff uploads", async () => {
    await setPeriod("open");
    const body = MINIMAL_PDF;

    const unauth = await uploadRoute(new NextRequest("http://localhost:3000/api/team/files/marketing", {
      method: "POST",
      headers: { "content-type": "application/pdf", origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: body as unknown as BodyInit,
    }), { params: Promise.resolve({ kind: "marketing" }) });
    expect(unauth.status).toBe(401);

    const staff = await createStaff("admin");
    const staffSession = await createSession({ type: "staff", staffId: staff.id, role: "admin" });
    const staffRes = await uploadRoute(postUpload("marketing", staffSession.token, body), { params: Promise.resolve({ kind: "marketing" }) });
    expect(staffRes.status).toBe(403);
  });

  it("prevents cross-team file access and enforces download authorization", async () => {
    const teamA = await createTeam("Alpha");
    const teamB = await createTeam("Beta");
    const sessionA = await createSession({ type: "team", teamId: teamA.id });
    const sessionB = await createSession({ type: "team", teamId: teamB.id });
    await setPeriod("open");

    const upload = await uploadRoute(postUpload("business", sessionA.token, MINIMAL_PDF, "biz.pdf"), { params: Promise.resolve({ kind: "business" }) });
    const uploaded = await upload.json();
    const fileId = uploaded.file.id as string;

    // Team B cannot download Team A file
    const bDownload = await downloadRoute(new NextRequest(`http://localhost:3000/api/files/${fileId}`, { headers: { cookie: cookie(sessionB.token) } }), { params: Promise.resolve({ id: fileId }) });
    expect(bDownload.status).toBe(404);

    // Unauthenticated cannot download
    const unauth = await downloadRoute(new NextRequest(`http://localhost:3000/api/files/${fileId}`), { params: Promise.resolve({ id: fileId }) });
    expect(unauth.status).toBe(401);

    // Team A can download own file
    const aDownload = await downloadRoute(new NextRequest(`http://localhost:3000/api/files/${fileId}`, { headers: { cookie: cookie(sessionA.token) } }), { params: Promise.resolve({ id: fileId }) });
    expect(aDownload.status).toBe(200);
    expect(aDownload.headers.get("content-type")).toBe("application/pdf");
    expect(aDownload.headers.get("x-content-type-options")).toBe("nosniff");

    // Business mentor can download business file; marketing cannot
    const businessMentor = await createStaff("business");
    const businessSession = await createSession({ type: "staff", staffId: businessMentor.id, role: "business" });
    const mentorDownload = await downloadRoute(new NextRequest(`http://localhost:3000/api/files/${fileId}`, { headers: { cookie: cookie(businessSession.token) } }), { params: Promise.resolve({ id: fileId }) });
    expect(mentorDownload.status).toBe(200);

    const marketing = await createStaff("marketing");
    const marketingSession = await createSession({ type: "staff", staffId: marketing.id, role: "marketing" });
    const marketingDownload = await downloadRoute(new NextRequest(`http://localhost:3000/api/files/${fileId}`, { headers: { cookie: cookie(marketingSession.token) } }), { params: Promise.resolve({ id: fileId }) });
    expect(marketingDownload.status).toBe(404);
  });

  it("replaces file, keeps only one active per kind, and preserves history", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const v1 = makePdfOfSize(1000);
    const v2 = makePdfOfSize(1200);
    const r1 = await uploadRoute(postUpload("marketing", session.token, v1, "v1.pdf"), { params: Promise.resolve({ kind: "marketing" }) });
    expect(r1.status).toBe(200);
    const r2 = await uploadRoute(postUpload("marketing", session.token, v2, "v2.pdf"), { params: Promise.resolve({ kind: "marketing" }) });
    expect(r2.status).toBe(200);

    const files = await prisma.deliverableFile.findMany({ where: { teamId: team.id, kind: "marketing" }, orderBy: { uploadedAt: "asc" } });
    expect(files).toHaveLength(2);
    expect(files.filter((f) => f.status === "active")).toHaveLength(1);
    expect(files.filter((f) => f.status === "replaced")).toHaveLength(1);
    expect(Number(files[1]?.sizeBytes)).toBe(1200);

    const status = await getTeamSubmissionStatus(team.id);
    expect(status.files.marketing?.originalFilename).toBe("v2.pdf");
    expect(status.files.marketing?.sizeBytes).toBe(1200);
  });

  it("enforces submission period states server-side for links and uploads", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    const linkReq = () => new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(session.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" }),
    });

    for (const state of ["not_configured", "not_activated", "upcoming", "closed"] as const) {
      await setPeriod(state);
      const linkRes = await linksRoute(linkReq());
      expect(linkRes.status).toBe(409);
      const upRes = await uploadRoute(postUpload("marketing", session.token, MINIMAL_PDF), { params: Promise.resolve({ kind: "marketing" }) });
      expect(upRes.status).toBe(409);
    }

    await setPeriod("open");
    const ok = await linksRoute(linkReq());
    expect(ok.status).toBe(200);
  });

  it("stores accurate sha256/size and cleans temp files", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const res = await uploadRoute(postUpload("evidence", session.token, MINIMAL_PDF, "evidence.pdf"), { params: Promise.resolve({ kind: "evidence" }) });
    expect(res.status).toBe(200);

    const row = await prisma.deliverableFile.findFirst({ where: { teamId: team.id, kind: "evidence", status: "active" } });
    expect(row).not.toBeNull();
    expect(Number(row?.sizeBytes)).toBe(MINIMAL_PDF.length);
    // sha256 of MINIMAL_PDF
    const crypto = await import("node:crypto");
    const expected = crypto.createHash("sha256").update(MINIMAL_PDF).digest("hex");
    expect(row?.sha256).toBe(expected);

    // tmp dir should be empty (or no leftover .part files)
    const { readdir } = await import("node:fs/promises");
    const tmpFiles = await readdir(path.join(uploadDir, "tmp"));
    expect(tmpFiles.filter((f) => f.endsWith(".part"))).toHaveLength(0);
  });
});
describe("replacement safety", () => {
  it("keeps previous valid file when replacement upload is invalid", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const v1 = makePdfOfSize(1000);
    const r1 = await uploadRoute(postUpload("business", session.token, v1, "v1.pdf"), { params: Promise.resolve({ kind: "business" }) });
    expect(r1.status).toBe(200);
    const before = await getTeamSubmissionStatus(team.id);

    // invalid replacement (fake pdf)
    const bad = await uploadRoute(postUpload("business", session.token, Buffer.from("not pdf"), "bad.pdf"), { params: Promise.resolve({ kind: "business" }) });
    expect(bad.status).toBe(400);

    const after = await getTeamSubmissionStatus(team.id);
    expect(after.files.business?.id).toBe(before.files.business?.id);
    expect(after.files.business?.sizeBytes).toBe(1000);
    expect(after.files.business?.originalFilename).toBe("v1.pdf");

    // old blob still downloadable
    const dl = await downloadRoute(new NextRequest(`http://localhost:3000/api/files/${before.files.business!.id}`, { headers: { cookie: cookie(session.token) } }), { params: Promise.resolve({ id: before.files.business!.id }) });
    expect(dl.status).toBe(200);
  });

  it("rejects download for missing/unauthorized file ids without leaking existence", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    const res = await downloadRoute(new NextRequest("http://localhost:3000/api/files/00000000-0000-0000-0000-000000000000", { headers: { cookie: cookie(session.token) } }), { params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000000" }) });
    expect(res.status).toBe(404);
  });
});

describe("submission completeness with optional evidence", () => {
  it("is fully submitted with the four mandatory deliverables and no evidence PDF", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    const linkRes = await linksRoute(new NextRequest("http://localhost:3000/api/team/submission/links", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookie(session.token), origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" }),
    }));
    expect(linkRes.status).toBe(200);

    for (const kind of ["marketing", "business"] as const) {
      const res = await uploadRoute(postUpload(kind, session.token, MINIMAL_PDF, `${kind}.pdf`), { params: Promise.resolve({ kind }) });
      expect(res.status).toBe(200);
    }

    const status = await getTeamSubmissionStatus(team.id);
    expect(status.files.evidence).toBeNull();
    expect(status.completeness).toEqual({ complete: true, mandatoryDone: 4, mandatoryTotal: 4, evidenceSubmitted: false });
  });

  it("accepts and replaces the optional evidence PDF without changing mandatory completion", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" } });
    for (const kind of ["marketing", "business"] as const) {
      await uploadRoute(postUpload(kind, session.token, MINIMAL_PDF, `${kind}.pdf`), { params: Promise.resolve({ kind }) });
    }

    const v1 = await uploadRoute(postUpload("evidence", session.token, makePdfOfSize(1000), "evidence-v1.pdf"), { params: Promise.resolve({ kind: "evidence" }) });
    expect(v1.status).toBe(200);
    const v2 = await uploadRoute(postUpload("evidence", session.token, makePdfOfSize(1200), "evidence-v2.pdf"), { params: Promise.resolve({ kind: "evidence" }) });
    expect(v2.status).toBe(200);

    const status = await getTeamSubmissionStatus(team.id);
    expect(status.files.evidence?.originalFilename).toBe("evidence-v2.pdf");
    expect(status.completeness).toEqual({ complete: true, mandatoryDone: 4, mandatoryTotal: 4, evidenceSubmitted: true });

    const rows = await prisma.deliverableFile.findMany({ where: { teamId: team.id, kind: "evidence" } });
    expect(rows.filter((row) => row.status === "active")).toHaveLength(1);
    expect(rows.filter((row) => row.status === "replaced")).toHaveLength(1);
  });

  it("is incomplete when a mandatory deliverable is missing", async () => {
    const team = await createTeam("Alpha");
    const session = await createSession({ type: "team", teamId: team.id });
    await setPeriod("open");

    await prisma.submission.create({ data: { teamId: team.id, githubUrl: "https://github.com/example/repo", designUrl: "https://figma.com/file/abc" } });
    await uploadRoute(postUpload("marketing", session.token, MINIMAL_PDF, "marketing.pdf"), { params: Promise.resolve({ kind: "marketing" }) });

    const status = await getTeamSubmissionStatus(team.id);
    expect(status.completeness).toEqual({ complete: false, mandatoryDone: 3, mandatoryTotal: 4, evidenceSubmitted: false });
  });
});
