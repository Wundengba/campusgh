import { test, expect } from "@playwright/test";

test("landing page loads and exposes main navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).not.toBeEmpty();
  await expect(page.locator("#main-content")).toBeAttached();
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeAttached();
});

test("shows combined student sign-in without a loading indicator while the app module loads", async ({ page }) => {
  await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("status", { name: "Loading Campus Ghana" })).not.toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  const signInMethods = page.getByRole("group", { name: "Sign-in method" }).getByRole("button");
  await expect(signInMethods).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Student ID / phone" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("textbox", { name: "Student ID or phone number" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create an account" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email address or Student ID" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Install CampusGhana" })).toBeVisible();
});

test("keeps account signup focused and avoids duplicate consent", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();

  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up with Gmail" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Legal information" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Back to sign in" })).toBeVisible();
});

test("provides an admin email sign-in that fits a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: "Admin email" }).click();

  await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email address" })).toHaveAttribute("type", "email");
  const password = page.locator('input[autocomplete="current-password"]');
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");
  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(documentWidth).toBeLessThanOrEqual(320);
  const card = await page.locator(".landing-box").boundingBox();
  expect(card).not.toBeNull();
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + card.height).toBeLessThanOrEqual(640);
});

test("shows install guidance when the browser has no native PWA prompt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Install CampusGhana" }).click();
  await expect(page.locator("#landing-install-help")).toBeVisible();
});
