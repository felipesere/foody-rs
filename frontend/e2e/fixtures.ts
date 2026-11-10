import {
  type APIRequestContext,
  test as base,
  expect,
} from "@playwright/test";

const BACKEND = "http://localhost:3000";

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

  /** A name that is unique to this test run, e.g. `flour-k3j2x`. */
  name(base: string) {
    return `${base}-${this.suffix}`;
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
    return this.post(`shoppinglists/${shoppinglistId}/items`, {
      ingredient_id: ingredientId,
      quantity,
    });
  }

  async recipe(
    name: string,
    opts: {
      tags?: string[];
      book?: { title: string; page: number };
      ingredients?: Array<{ id: number; quantity: string }>;
    } = {},
  ) {
    const book = opts.book ?? { title: "Test Book", page: 1 };
    const created = await this.post<Created>("recipes", {
      recipe: {
        name: this.name(name),
        tags: opts.tags ?? [],
        rating: 0,
        notes: "",
        duration: null,
        source: "book",
        book_title: book.title,
        book_page: book.page,
      },
      ingredients: (opts.ingredients ?? []).map((i) => ({
        ingredient_id: i.id,
        quantity: i.quantity,
      })),
    });
    return { ...created, name: this.name(name) };
  }
}

type Fixtures = {
  /** Signs the browser in as a seeded user through the backend's dev login. */
  signInAs: (email: string) => Promise<void>;
  /** Signed in as felipe@example.com, with a helper to create test data. */
  seed: Seed;
};

export const test = base.extend<Fixtures>({
  signInAs: async ({ context }, use) => {
    await use(async (email) => {
      // `context.request` shares its cookie jar with the pages in the context.
      const response = await context.request.post(`${BACKEND}/dev/login`, {
        data: { as: email },
      });
      expect(response.ok()).toBeTruthy();
    });
  },
  seed: async ({ context, signInAs }, use) => {
    await signInAs("felipe@example.com");
    await use(
      new Seed(context.request, Math.random().toString(36).slice(2, 8)),
    );
  },
});

export { expect };
