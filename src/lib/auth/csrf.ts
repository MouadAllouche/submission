import { NextResponse, type NextRequest } from "next/server";

/**
 * T-07: SameSite cookie plus strict Origin / Sec-Fetch-Site check for mutating
 * requests. Reject missing/mismatched origin for state-changing routes.
 */
export function enforceSameOrigin(request: NextRequest): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite) {
    if (secFetchSite === "same-origin" || secFetchSite === "none") {
      return null;
    }
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Non-browser or privacy-stripped requests: reject for cookie-authenticated
    // mutating endpoints.
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const requestOrigin = request.nextUrl.origin;
  if (originUrl.origin !== requestOrigin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
