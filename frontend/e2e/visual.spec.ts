import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { VISUAL_USER } from "./visual-data.ts";

/*
 * Baselines for the screens the UI refactor will touch. Each screen gets two:
 *
 *  - an ARIA snapshot (structure: roles, names, headings, labels). It survives
 *    restyling, so a diff means the structure or accessibility changed.
 *  - a screenshot. It WILL change when we restyle on purpose: review the image
 *    diff, then refresh with `npm run e2e -- visual --update-snapshots`.
 *
 * The data comes from `visual-data.ts` (a dedicated, re-seeded group).
 */

test.beforeEach(async ({ signInAs }) => {
  await signInAs(VISUAL_USER);
});

/** Ids in links change on every run; normalise them so the text is stable. */
function stable(aria: string) {
  return aria.replace(/(\/[a-z]+)\/\d+/g, "$1/:id");
}

async function expectBaseline(page: Page, name: string) {
  // Let queries settle (the shopping list also polls) before capturing.
  await page.waitForLoadState("networkidle");

  // The dev-only TanStack devtools float over every page; keep them out of the
  // baselines (display:none also removes them from the accessibility tree).
  await page.addStyleTag({
    content: ".TanStackRouterDevtools, .tsqd-parent-container { display: none !important; }",
  });

  expect(stable(await page.locator("body").ariaSnapshot())).toMatchSnapshot(
    `${name}.aria.yml`,
  );
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: true,
    animations: "disabled",
  });
}

async function idOf(
  page: Page,
  collection: "shoppinglists" | "recipes",
  name: string,
) {
  const response = await page.context().request.get(
    `http://localhost:3000/api/v1/${collection}`,
  );
  const body = await response.json();
  const found = body[collection].find((r: { name: string }) => r.name === name);
  expect(found, `${name} in ${collection}`).toBeTruthy();
  return found.id as number;
}

test("login page, signed out", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expectBaseline(page, "login");
});

test("shopping lists overview", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Weekly shop" })).toBeVisible();
  await expectBaseline(page, "shoppinglists");
});

test("shopping list, grouped by aisle", async ({ page }) => {
  const id = await idOf(page, "shoppinglists", "Weekly shop");
  await page.goto(`/shoppinglist/${id}`);
  await expect(page.getByText("Apples")).toBeVisible();
  await expectBaseline(page, "shoppinglist");
});

test("shopping list, options open", async ({ page }) => {
  const id = await idOf(page, "shoppinglists", "Weekly shop");
  await page.goto(`/shoppinglist/${id}`);
  await page.getByRole("button", { name: "More..." }).click();
  await expect(page.getByText("Filter and Sort")).toBeVisible();
  await expectBaseline(page, "shoppinglist-options");
});

test("shopping list, expanded item", async ({ page }) => {
  const id = await idOf(page, "shoppinglists", "Weekly shop");
  await page.goto(`/shoppinglist/${id}`);
  const item = page.getByRole("listitem").filter({ hasText: "Flour" });
  // The chevron is a plain div, the last element in the row.
  await item.locator("div").last().click();
  await expect(item.getByRole("button", { name: "Edit" })).toBeVisible();
  await expectBaseline(page, "shoppinglist-item");
});

test("shopping list, on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = await idOf(page, "shoppinglists", "Weekly shop");
  await page.goto(`/shoppinglist/${id}`);
  await expect(page.getByText("Apples")).toBeVisible();
  await expectBaseline(page, "shoppinglist-phone");
});

test("recipes overview", async ({ page }) => {
  await page.goto("/recipes");
  await expect(page.getByText("Banana bread")).toBeVisible();
  await expectBaseline(page, "recipes");
});

test("recipe, viewing", async ({ page }) => {
  const id = await idOf(page, "recipes", "Banana bread");
  await page.goto(`/recipes/${id}`);
  await expect(
    page.getByRole("heading", { name: "Banana bread" }),
  ).toBeVisible();
  await expectBaseline(page, "recipe");
});

test("recipe, editing", async ({ page }) => {
  const id = await idOf(page, "recipes", "Banana bread");
  await page.goto(`/recipes/${id}?editing=true`);
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await expectBaseline(page, "recipe-editing");
});

test("new recipe", async ({ page }) => {
  await page.goto("/recipes/new");
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await expectBaseline(page, "recipe-new");
});
