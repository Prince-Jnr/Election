import { test, expect } from "@playwright/test";

test("unauthenticated visitors are sent to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/auth$/);
  await page.goto("/elections");
  await expect(page).toHaveURL(/\/auth$/);
});

test("admin command center requires a session", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/auth$/);
});
