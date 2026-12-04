import { expect, test } from "@playwright/test";

test("staff login page renders", async ({ page }) => {
  await page.goto("/mentor/login");
  await expect(page.getByRole("heading", { name: "Staff login" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("business mentor portal requires authorized staff session", async ({ page }) => {
  await page.goto("/mentor/business");
  await expect(page.getByRole("heading", { name: "Access required" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to staff login" })).toBeVisible();
});

test("marketing mentor portal requires authorized staff session", async ({ page }) => {
  await page.goto("/mentor/marketing");
  await expect(page.getByRole("heading", { name: "Access required" })).toBeVisible();
});

test("technical mentor portal requires authorized staff session", async ({ page }) => {
  await page.goto("/mentor/technical");
  await expect(page.getByRole("heading", { name: "Access required" })).toBeVisible();
});
