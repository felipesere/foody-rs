import "@testing-library/dom";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as v from "valibot";
import { beforeEach, expect, test } from "vitest";
import fixture from "../../../test-fixtures/api/v1/recipes/show--no-source.json";
import { type Recipe, RecipeSchema } from "../../api/v1/recipes.ts";
import { cookProgressKey } from "../../hooks/useCookProgress.ts";
import { CookMode } from "./cookMode.tsx";

const baseRecipe = v.parse(RecipeSchema, fixture);
const recipe: Recipe = {
  ...baseRecipe,
  steps: ["Chop the onions.", "Fry them.", "Add the stock."],
};

beforeEach(() => localStorage.clear());

const renderCook = (r: Recipe = recipe, onBack = () => {}) =>
  render(<CookMode recipe={r} onBack={onBack} />);

const stepButton = (name: RegExp) => screen.getByRole("button", { name });
const currentStep = () =>
  screen
    .getAllByRole("button")
    .find((b) => b.getAttribute("aria-current") === "step");

test("highlights the first step that isn't done, moving on as steps are ticked", async () => {
  const user = userEvent.setup();
  renderCook();

  expect(currentStep()?.textContent).toContain("Chop the onions.");
  expect(screen.getByText("0 of 3 steps done")).toBeDefined();

  await user.click(stepButton(/Chop the onions/));
  expect(stepButton(/Chop the onions/).getAttribute("aria-pressed")).toBe(
    "true",
  );
  expect(currentStep()?.textContent).toContain("Fry them.");
  expect(screen.getByText("1 of 3 steps done")).toBeDefined();

  // Unticking puts the highlight back.
  await user.click(stepButton(/Chop the onions/));
  expect(currentStep()?.textContent).toContain("Chop the onions.");
});

test("says so when every step is done", async () => {
  const user = userEvent.setup();
  renderCook();

  for (const step of [/Chop/, /Fry/, /Add the stock/]) {
    await user.click(stepButton(step));
  }

  expect(currentStep()).toBeUndefined();
  expect(screen.getByText("All steps done. Enjoy!")).toBeDefined();
});

test("ticks off ingredients", async () => {
  const user = userEvent.setup();
  renderCook();

  const onions = screen.getByRole("button", { name: /Onions/ });
  await user.click(onions);

  expect(onions.getAttribute("aria-pressed")).toBe("true");
});

test("remembers progress across a reload, until reset", async () => {
  const user = userEvent.setup();
  renderCook();
  await user.click(stepButton(/Chop/));
  await user.click(screen.getByRole("button", { name: /Onions/ }));
  cleanup();

  renderCook();
  expect(screen.getByText("1 of 3 steps done")).toBeDefined();
  expect(
    screen.getByRole("button", { name: /Onions/ }).getAttribute("aria-pressed"),
  ).toBe("true");

  await user.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByText("0 of 3 steps done")).toBeDefined();
  expect(localStorage.getItem(cookProgressKey(recipe.id))).toBeNull();
});

test("forgets ticked steps once the recipe's steps have changed", async () => {
  const user = userEvent.setup();
  renderCook();
  await user.click(stepButton(/Chop/));
  cleanup();

  const edited = { ...recipe, steps: ["Brown the meat.", ...recipe.steps] };
  renderCook(edited);

  expect(screen.getByText("0 of 4 steps done")).toBeDefined();
  expect(currentStep()?.textContent).toContain("Brown the meat.");
});

test("goes back to the recipe", async () => {
  const user = userEvent.setup();
  let wentBack = false;
  renderCook(recipe, () => {
    wentBack = true;
  });

  await user.click(screen.getByRole("button", { name: "Back to recipe" }));

  expect(wentBack).toBe(true);
});

test("tolerates malformed saved progress", async () => {
  const user = userEvent.setup();
  localStorage.setItem(
    cookProgressKey(recipe.id),
    JSON.stringify({ steps: JSON.stringify(recipe.steps), doneSteps: "oops" }),
  );
  renderCook();
  expect(screen.getByText("0 of 3 steps done")).toBeDefined();

  await user.click(screen.getByRole("button", { name: /Onions/ }));
  expect(
    screen.getByRole("button", { name: /Onions/ }).getAttribute("aria-pressed"),
  ).toBe("true");
});
