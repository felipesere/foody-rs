import { expect, test } from "./fixtures";

test("lists recipes alphabetically with their source", async ({
  page,
  seed,
}) => {
  const recipe = await seed.recipe("pancakes", {
    book: { title: "Breakfast Book", page: 12 },
  });

  await page.goto("/recipes");

  const card = page.getByRole("listitem").filter({ hasText: recipe.name });
  await expect(card).toContainText("Breakfast Book");
  await expect(card).toContainText("p.12");
});

test("expands a recipe to show its ingredients", async ({ page, seed }) => {
  const flour = await seed.ingredient("flour");
  const recipe = await seed.recipe("bread", {
    ingredients: [{ id: flour.id, quantity: "500g" }],
  });

  await page.goto("/recipes");
  const card = page.getByRole("listitem").filter({ hasText: recipe.name });
  await expect(card).not.toContainText(flour.name);

  await card.getByRole("button", { name: "Details" }).click();
  await expect(card).toContainText(flour.name);
  await expect(card).toContainText("500");
});

test("filters recipes by a word search", async ({ page, seed }) => {
  const soup = await seed.recipe("tomato-soup");
  const cake = await seed.recipe("carrot-cake");

  await page.goto("/recipes");
  await expect(
    page.getByRole("listitem").filter({ hasText: cake.name }),
  ).toBeVisible();

  await page.getByPlaceholder("anything...").fill(soup.name);
  await page.getByPlaceholder("anything...").press("Enter");

  const cards = page.getByRole("list").getByRole("listitem");
  await expect(cards.filter({ hasText: soup.name })).toHaveCount(1);
  await expect(cards.filter({ hasText: cake.name })).toHaveCount(0);
});

test("creates a recipe with an ingredient", async ({ page, seed }) => {
  const rice = await seed.ingredient("rice");
  const name = seed.name("risotto");

  await page.goto("/recipes");
  await page.getByRole("button", { name: "New Recipe" }).click();
  await expect(page).toHaveURL(/\/recipes\/new/);

  await page.getByRole("textbox").first().fill(name);

  // The backend requires a book title and page for book-sourced recipes.
  const bookTitle = page.getByPlaceholder("Book title...");
  await bookTitle.fill("Rice Book");
  await bookTitle.press("Enter");
  await page.getByPlaceholder("...page...").fill("42");
  await page.getByPlaceholder("...page...").blur();

  await page.getByPlaceholder("ingredient...").fill(rice.name);
  await page
    .getByRole("listitem")
    .filter({ hasText: rice.name })
    .first()
    .click();
  const quantity = page.getByPlaceholder("e.g. 200g");
  await quantity.fill("300g");
  // The tag editor has its own "Add", so pick the one beside the quantity.
  await quantity.locator("xpath=following-sibling::button").click();

  await page.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(/\/recipes\/\d+/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText(rice.name)).toBeVisible();
});

test("edits a recipe's name", async ({ page, seed }) => {
  const recipe = await seed.recipe("stew");
  const renamed = seed.name("hotpot");

  await page.goto(`/recipes/${recipe.id}`);
  await expect(page.getByRole("heading", { name: recipe.name })).toBeVisible();

  await page.getByRole("button", { name: "Edit" }).click();
  const name = page.getByRole("textbox").first();
  await name.fill(renamed);
  await name.blur();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
});

test("deletes a recipe", async ({ page, seed }) => {
  const recipe = await seed.recipe("doomed");

  await page.goto("/recipes");
  const card = page.getByRole("listitem").filter({ hasText: recipe.name });
  await card.getByRole("button", { name: "Delete" }).click();

  await expect(page.getByText(recipe.name)).toHaveCount(0);
});

test("adds a recipe to a shopping list", async ({ page, seed }) => {
  const flour = await seed.ingredient("flour");
  const recipe = await seed.recipe("scones", {
    ingredients: [{ id: flour.id, quantity: "250g" }],
  });
  const list = await seed.shoppinglist("baking");

  await page.goto("/recipes");
  const card = page.getByRole("listitem").filter({ hasText: recipe.name });
  await card.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: list.name }).click();

  await page.goto(`/shoppinglist/${list.id}`);
  await expect(
    page.getByRole("listitem").filter({ hasText: flour.name }),
  ).toContainText("250g");
});
