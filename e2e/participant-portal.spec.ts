import { expect, test } from "@playwright/test";

test("guidelines page is public and shows deliverables", async ({ page }) => {
  await page.goto("/guidelines");
  await expect(page.getByRole("heading", { name: "Submission guidelines" })).toBeVisible();
  await expect(page.getByText("Required deliverables (4 mandatory + 1 optional)")).toBeVisible();
  await expect(page.getByRole("heading", { name: "4. Problem-validation evidence" })).toBeVisible();
  await expect(page.getByText("20 MiB").first()).toBeVisible();
});

test("login page renders team code form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Team login" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Team code" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("team portal requires sign-in when unauthenticated", async ({ page }) => {
  await page.goto("/team");
  await expect(page.getByRole("heading", { name: "Team sign-in required" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to team login" })).toBeVisible();
});
