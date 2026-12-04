import { expect, test } from "@playwright/test";

test("public rankings page is accessible and does not expose unpublished data", async ({ page }) => {
  await page.goto("/rankings");
  await expect(page.getByRole("heading", { name: "Competition rankings" })).toBeVisible();
  await expect(page.getByText("Rankings not published yet")).toBeVisible();
  await expect(page.getByText("Temporarily unavailable")).toBeVisible();
  // no leaderboard table when unpublished
  await expect(page.getByRole("columnheader", { name: "Rank" })).toHaveCount(0);
});
