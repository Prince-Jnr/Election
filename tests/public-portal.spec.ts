import { test, expect } from "@playwright/test";

// Requires web on :3000/:3001 + API on :4000 with migrated DB.
test("public portal renders homepage + directory without login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Every result\./i })).toBeVisible();
  await page.goto("/elections");
  await expect(page.getByRole("heading", { name: /Election directory/i })).toBeVisible();
});

test("admin command center requires admin login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/auth\?mode=admin/);
});
