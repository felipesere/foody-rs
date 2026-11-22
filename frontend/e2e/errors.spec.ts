import { expect, test } from "./fixtures.ts";

test.beforeEach(async ({ signInAs }) => {
  await signInAs("felipe@example.com");
});

test("a failing request shows the error panel, and Try again recovers", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({ status: 500, body: "boom" }),
  );
  await page.goto("/recipes");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Sorry, there is a problem");
  await expect(page).toHaveURL(/\/recipes/);

  await page.unroute("**/api/v1/me");
  await alert.getByRole("button", { name: "Try again" }).click();

  await expect(alert).toBeHidden();
  await expect(page.getByRole("button", { name: "New Recipe" })).toBeVisible();
});

test("an unknown address shows the not-found page", async ({ page }) => {
  await page.goto("/no/such/page");

  await expect(page.getByText("Page not found")).toBeVisible();
});

test("a rejected recipe save tells the user why", async ({ page, seed }) => {
  await page.goto("/recipes/new");
  const name = page.getByRole("textbox").first();
  await name.fill(seed.name("incomplete"));
  await name.blur();

  // No book title or page: the backend answers 422.
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("Book title can't be blank")).toBeVisible();
  await expect(page).toHaveURL(/\/recipes\/new/);
});

test("a page whose data fails to load shows the error panel and recovers", async ({
  page,
}) => {
  await page.route("**/api/v1/recipes", (route) =>
    route.fulfill({ status: 500, body: "boom" }),
  );
  await page.goto("/recipes");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Sorry, there is a problem");

  await page.unroute("**/api/v1/recipes");
  await alert.getByRole("button", { name: "Try again" }).click();

  await expect(alert).toBeHidden();
  await expect(page.getByRole("button", { name: "New Recipe" })).toBeVisible();
});

test("a widget that fails to load leaves the rest of the page usable", async ({
  page,
}) => {
  await page.route("**/api/v1/ingredients", (route) =>
    route.fulfill({ status: 500, body: "boom" }),
  );
  await page.goto("/recipes/new");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Could not load the ingredients");
  await expect(page.getByPlaceholder("New Name...")).toBeVisible();

  await page.unroute("**/api/v1/ingredients");
  await alert.getByRole("button", { name: "Try again" }).click();

  await expect(alert).toBeHidden();
  await expect(page.getByPlaceholder("ingredient...")).toBeVisible();
});

test("a slow page announces that it is loading", async ({ page }) => {
  await page.route("**/api/v1/recipes", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto("/recipes");

  await expect(page.getByRole("status")).toHaveText("Loading…");
  await expect(page.getByRole("button", { name: "New Recipe" })).toBeVisible();
  await expect(page.getByRole("status")).toBeHidden();
});
