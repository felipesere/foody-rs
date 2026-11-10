import { expect, test } from "./fixtures";

test("creates a shopping list from the overview", async ({ page, seed }) => {
  const name = seed.name("weekend");

  await page.goto("/");
  await page.getByPlaceholder("New shoppinglist").fill(name);
  await page.getByRole("button", { name: "Create" }).click();

  await expect(page.getByRole("link", { name })).toBeVisible();
});

test("opens a list and checks an item off", async ({ page, seed }) => {
  const list = await seed.shoppinglist("groceries");
  const flour = await seed.ingredient("flour");
  await seed.addItem(list.id, flour.id, "500g");

  await page.goto("/");
  await page.getByRole("link", { name: list.name }).click();
  await expect(page).toHaveURL(/\/shoppinglist\/\d+/);

  const item = page.getByRole("listitem").filter({ hasText: flour.name });
  await expect(item).toContainText("500g");

  // The UI updates optimistically, so wait for the save to reach the server
  // before reloading. `check()` isn't used: the checkbox is controlled by the
  // query cache and it asserts the new state immediately.
  const saved = page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.url().includes("/items/"),
  );
  await item.getByRole("checkbox").click();
  await saved;
  await expect(item.getByRole("checkbox")).toBeChecked();

  // The state is persisted, not just local: it survives a reload.
  await page.reload();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: flour.name })
      .getByRole("checkbox"),
  ).toBeChecked();
});

test("adds an ingredient with a quantity to a list", async ({ page, seed }) => {
  const list = await seed.shoppinglist("groceries");
  const sugar = await seed.ingredient("sugar");

  await page.goto(`/shoppinglist/${list.id}`);
  await page.getByRole("button", { name: "More..." }).click();

  await page.getByPlaceholder("ingredient...").fill(sugar.name);
  await page
    .getByRole("listitem")
    .filter({ hasText: sugar.name })
    .first()
    .click();
  await page.getByPlaceholder("e.g. 200g").fill("250g");
  await page.getByRole("button", { name: "Add", exact: true }).click();

  const item = page.getByRole("listitem").filter({ hasText: sugar.name });
  await expect(item).toContainText("250g");
});

test("groups items under their aisle", async ({ page, seed }) => {
  const list = await seed.shoppinglist("groceries");
  const bakery = await seed.aisle("bakery");
  const bread = await seed.ingredient("bread", { aisleId: bakery.id });
  await seed.addItem(list.id, bread.id, "1");

  await page.goto(`/shoppinglist/${list.id}`);

  await expect(
    page.getByText(bakery.name, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: bread.name }),
  ).toBeVisible();
});

test("deletes a shopping list from its menu", async ({ page, seed }) => {
  const list = await seed.shoppinglist("temporary");

  await page.goto("/");
  const row = page.getByRole("listitem").filter({ hasText: list.name });
  await row.getByRole("button", { name: "≡" }).click();
  await page.getByRole("button", { name: "Delete" }).click();

  await expect(page.getByRole("link", { name: list.name })).toHaveCount(0);
});
