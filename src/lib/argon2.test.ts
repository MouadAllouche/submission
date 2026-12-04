import { hash, verify } from "@node-rs/argon2";
import { describe, expect, it } from "vitest";

describe("Argon2id availability", () => {
  it("hashes with Argon2id and verifies the password", async () => {
    // @node-rs/argon2 defaults to Argon2id. Use the OWASP baseline parameters
    // proposed in T-03 and assert the PHC prefix to prove the algorithm.
    const digest = await hash("foundation-test-password", {
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });

    expect(digest.startsWith("$argon2id$")).toBe(true);
    await expect(verify(digest, "foundation-test-password")).resolves.toBe(true);
    await expect(verify(digest, "wrong-password")).resolves.toBe(false);
  });
});
