import { hash, verify } from "@node-rs/argon2";

// OWASP Argon2id baseline (T-03). Used for staff passwords only (D-04/D-25).
const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // Malformed hash or verification error must not leak details.
    return false;
  }
}
