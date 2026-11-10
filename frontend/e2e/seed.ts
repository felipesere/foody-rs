import { type APIRequestContext, expect } from "@playwright/test";

export const BACKEND = "http://localhost:3000";

type Created = { id: number; name: string };

/**
 * Creates records through the Rails API as the signed-in user. Every name gets
 * a per-test suffix so tests can share the e2e database without colliding.
 */
export class Seed {
  constructor(
    private readonly api: APIRequestContext,
    private readonly suffix: string,
  ) {}

  /** A name that is unique to this test run, e.g. `flour-k3j2x`. With an empty
   * suffix the name is used as-is, which the visual baselines rely on. */
  name(base: string) {
    return this.suffix ? `${base}-${this.suffix}` : base;
  }

  private async post<T>(path: string, data: unknown): Promise<T> {
    const response = await this.api.post(`${BACKEND}/api/v1/${path}`, { data });
    expect(response.ok(), `POST ${path} -> ${response.status()}`).toBeTruthy();
    return (await response.json()) as T;
  }

  aisle(name: string) {
    return this.post<Created>("aisles", { aisle: { name: this.name(name) } });
  }

  async ingredient(name: string, opts: { aisleId?: number } = {}) {
    const created = await this.post<Created>("ingredients", {
      ingredient: {
        name: this.name(name),
        tags: [],
        aisle_id: opts.aisleId,
      },
    });
    return { ...created, name: this.name(name) };
  }

  async shoppinglist(name: string) {
    const created = await this.post<Created>("shoppinglists", {
      name: this.name(name),
    });
    return { ...created, name: this.name(name) };
  }

  addItem(shoppinglistId: number, ingredientId: number, quantity: string) {
    return this.post<{ id: number }>(`shoppinglists/${shoppinglistId}/items`, {
      ingredient_id: ingredientId,
      quantity,
    });
  }

  async putInBasket(shoppinglistId: number, itemId: number) {
    const response = await this.api.put(
      `${BACKEND}/api/v1/shoppinglists/${shoppinglistId}/items/${itemId}`,
      { data: { in_basket: true } },
    );
    expect(response.ok(), `PUT item -> ${response.status()}`).toBeTruthy();
  }

  async recipe(
    name: string,
    opts: {
      tags?: string[];
      book?: { title: string; page: number };
      website?: string;
      rating?: number;
      duration?: string;
      ingredients?: Array<{ id: number; quantity: string }>;
    } = {},
  ) {
    const book = opts.book ?? { title: "Test Book", page: 1 };
    const source = opts.website
      ? { source: "website", website_url: opts.website }
      : { source: "book", book_title: book.title, book_page: book.page };
    const created = await this.post<Created>("recipes", {
      recipe: {
        name: this.name(name),
        tags: opts.tags ?? [],
        rating: opts.rating ?? 0,
        notes: "",
        duration: opts.duration ?? null,
        ...source,
      },
      ingredients: (opts.ingredients ?? []).map((i) => ({
        ingredient_id: i.id,
        quantity: i.quantity,
      })),
    });
    return { ...created, name: this.name(name) };
  }
}
