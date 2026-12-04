import { createHmac, timingSafeEqual } from "node:crypto";

const BIDI_MARKS = /[\u200E\u200F]/g;

function requireHmacKey(): string {
  const key = process.env.TEAM_CODE_HMAC_KEY;
  if (!key) {
    throw new Error("TEAM_CODE_HMAC_KEY is not set");
  }
  return key;
}

/**
 * D-38/D-25: normalize a team code exactly as specified.
 * - trim leading/trailing whitespace
 * - remove only U+200E and U+200F
 * - preserve capitalization, hyphens, internal whitespace, and all other chars
 * - no Unicode NFC/NFKC, no case folding
 */
export function normalizeTeamCode(input: string): string {
  return input.trim().replace(BIDI_MARKS, "");
}

export function teamCodeDigest(normalizedCode: string): string {
  const key = requireHmacKey();
  return createHmac("sha256", key).update(normalizedCode, "utf8").digest("hex");
}

export function digestTeamCodeInput(input: string): string {
  return teamCodeDigest(normalizeTeamCode(input));
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

// Generates a new team code. Shown once by admins; only the digest is stored.
// Format is a readable high-entropy token; it is not a validation gate.
export function generateTeamCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}`;
}
