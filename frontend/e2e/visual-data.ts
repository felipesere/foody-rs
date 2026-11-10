import { request } from "@playwright/test";
import { BACKEND, Seed } from "./seed.ts";

export const VISUAL_USER = "visual@example.com";

/**
 * Fixed, human-readable data in the "Visual Baseline" group, so snapshots are
 * stable between runs. The group is wiped and re-created by global setup first.
 */
export async function seedVisualData() {
  const api = await request.newContext();
  const login = await api.post(`${BACKEND}/dev/login`, {
    data: { as: VISUAL_USER },
  });
  if (!login.ok()) throw new Error(`visual login failed: ${login.status()}`);

  const seed = new Seed(api, "");

  const produce = await seed.aisle("Produce");
  const bakery = await seed.aisle("Bakery");

  const apples = await seed.ingredient("Apples", { aisleId: produce.id });
  const bread = await seed.ingredient("Bread", { aisleId: bakery.id });
  const flour = await seed.ingredient("Flour");

  const weekly = await seed.shoppinglist("Weekly shop");
  await seed.addItem(weekly.id, apples.id, "6");
  await seed.addItem(weekly.id, flour.id, "500g");
  const breadItem = await seed.addItem(weekly.id, bread.id, "1");
  await seed.putInBasket(weekly.id, breadItem.id);
  await seed.shoppinglist("Party");

  await seed.recipe("Banana bread", {
    book: { title: "Baking Basics", page: 42 },
    tags: ["baking", "dessert"],
    rating: 4,
    duration: "1h",
    ingredients: [
      { id: flour.id, quantity: "300g" },
      { id: apples.id, quantity: "2" },
    ],
  });
  await seed.recipe("Tomato soup", {
    website: "https://soup.example.com/tomato",
    tags: ["soup"],
    rating: 3,
  });

  await api.dispose();
}
