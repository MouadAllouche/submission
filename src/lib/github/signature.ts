import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyGithubWebhookSignature(params: {
  secret: string;
  body: Uint8Array;
  signatureHeader: string | null;
}): boolean {
  const header = params.signatureHeader;
  if (!header || !params.secret) return false;
  const m = header.match(/^sha256=([a-f0-9]{64})$/i);
  if (!m) return false;
  const provided = Buffer.from(m[1]!, "hex");
  const expected = createHmac("sha256", params.secret).update(params.body).digest();
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}
