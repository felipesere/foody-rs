import { HTTPError, NetworkError } from "ky";
import { expect, test } from "vitest";
import { apiErrorMessage } from "./index.ts";

type Options = ConstructorParameters<typeof HTTPError>[2];

function failure(status: number, data?: unknown) {
  const error = new HTTPError(
    new Response(null, { status }),
    new Request("http://localhost/api/v1/thing"),
    {} as Options,
  );
  error.data = data;
  return apiErrorMessage(error);
}

test("uses the validation messages Rails sends back", () => {
  expect(
    failure(422, { errors: ["Book title can't be blank", "Page is missing"] }),
  ).toBe("Book title can't be blank; Page is missing");
});

test("describes failures without a usable body by their status", () => {
  expect(failure(500)).toMatch(/server had a problem/);
  expect(failure(401)).toMatch(/sign in again/);
  expect(failure(404)).toMatch(/\(404\)/);
  expect(failure(422, { errors: [] })).toMatch(/\(422\)/);
});

test("recognises a network failure", () => {
  const error = new NetworkError(new Request("http://localhost/api/v1/thing"));
  expect(apiErrorMessage(error)).toMatch(/Could not reach the server/);
});
