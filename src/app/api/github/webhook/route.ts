import { NextResponse, type NextRequest } from "next/server";
import { handleGithubWebhook } from "@/lib/github/webhook";

export async function POST(request: NextRequest) {
  const body = new Uint8Array(await request.arrayBuffer());
  const result = await handleGithubWebhook({
    body,
    signatureHeader: request.headers.get("x-hub-signature-256"),
    deliveryId: request.headers.get("x-github-delivery"),
    event: request.headers.get("x-github-event"),
  });

  // Never leak internal details. Keep responses generic.
  return NextResponse.json(
    { ok: result.ok, message: result.message },
    { status: result.status },
  );
}
