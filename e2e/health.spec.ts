import { expect, test } from "@playwright/test";

test("home page renders and launches a browser", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Kodikos Submission Platform" }),
  ).toBeVisible();
});

test("health endpoint returns 200 and reports the database as up", async ({
  request,
}) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toEqual({
    status: "ok",
    database: "up",
  });
});
