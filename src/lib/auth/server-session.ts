import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, getSessionByToken, type AuthenticatedSession } from "./session";

export async function getServerSession(): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return getSessionByToken(token);
}
