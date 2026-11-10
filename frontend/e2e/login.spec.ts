import { expect, test } from "./fixtures";

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/recipes");

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("a signed-in user sees their name and can reach recipes", async ({
  page,
  signInAs,
}) => {
  await signInAs("felipe@example.com");

  await page.goto("/");
  await expect(page.locator("nav")).toContainText(/felipe/i);

  await page.getByRole("link", { name: /recipes/i }).click();
  await expect(page).toHaveURL(/\/recipes/);
});
