import { test as base, expect } from "@playwright/test";
import { BACKEND, Seed } from "./seed.ts";

type Fixtures = {
  /** Signs the browser in as a seeded user through the backend's dev login. */
  signInAs: (email: string) => Promise<void>;
  /** Signed in as felipe@example.com, with a helper to create test data. */
  seed: Seed;
};

export const test = base.extend<Fixtures>({
  // The app loads JetBrains Mono from Google Fonts. Blocking it keeps the run
  // offline-safe and makes screenshots use the same fallback monospace font.
  context: async ({ context }, use) => {
    await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
      route.abort(),
    );
    await use(context);
  },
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
