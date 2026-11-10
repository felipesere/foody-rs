import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// The shared keyboard focus ring (`:focus-visible` in index.css): a 3px solid
// yellow outline, the same on buttons, links and text fields.
const RING = {
  "outline-style": "solid",
  "outline-width": "3px",
  "outline-color": "rgb(255, 221, 0)",
} as const;

async function expectRing(el: Locator) {
  for (const [property, value] of Object.entries(RING)) {
    await expect(el).toHaveCSS(property, value);
  }
}

/** Tab until `target` has focus, so `:focus-visible` is triggered by keyboard. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("never reached the target with Tab");
}

test.beforeEach(async ({ signInAs }) => {
  await signInAs("felipe@example.com");
});

test("buttons show the focus ring when reached by keyboard", async ({
  page,
}) => {
  await page.goto("/recipes");
  const button = page.getByRole("button", { name: "New Recipe" });

  await expect(button).not.toHaveCSS("outline-color", RING["outline-color"]);
  await tabTo(page, button);
  await expectRing(button);
});

test("links show the focus ring when reached by keyboard", async ({ page }) => {
  await page.goto("/recipes");
  const link = page.getByRole("link", { name: "Ingredients" });

  await tabTo(page, link);
  await expectRing(link);
});

test("text fields show the same focus ring", async ({ page }) => {
  await page.goto("/");
  const input = page.getByPlaceholder("New shoppinglist");

  await input.click();
  await expectRing(input);
});

/** The ingredient "Add" on the new-recipe page is disabled until filled in. */
async function disabledButton(page: Page) {
  await page.goto("/recipes/new");
  const add = page.getByRole("button", { name: "Add", exact: true }).last();
  await expect(add).toBeDisabled();
  return add;
}

test("disabled buttons are flat and not-allowed", async ({ page }) => {
  const add = await disabledButton(page);

  await expect(add).toHaveCSS("cursor", "not-allowed");
  await expect(add).toHaveCSS("box-shadow", "none");
});

test("a disabled dark button is greyed out too", async ({ page }) => {
  // Destructive buttons use the dark variant; the disabled look has to win.
  const add = await disabledButton(page);
  const before = await add.evaluate((el) => getComputedStyle(el).backgroundColor);

  await add.evaluate((el) => el.classList.add("dark"));

  await expect(add).toHaveCSS("background-color", before);
  await expect(add).not.toHaveCSS("background-color", "rgb(51, 54, 59)");
});
