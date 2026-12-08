import "@testing-library/dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test } from "vitest";
import { RecipeSteps } from "./recipeSteps.tsx";

// Holds the steps the way the recipe pages do, so edits feed back in.
function Harness(props: { editing: boolean; initial: string[] }) {
  const [steps, setSteps] = useState(props.initial);
  return (
    <>
      <RecipeSteps
        editing={props.editing}
        steps={steps}
        onSetSteps={setSteps}
      />
      <output data-testid="steps">{JSON.stringify(steps)}</output>
    </>
  );
}

const currentSteps = () =>
  JSON.parse(screen.getByTestId("steps").textContent || "[]");

test("shows the steps as a numbered list when not editing", () => {
  render(<Harness editing={false} initial={["Chop.", "Fry."]} />);

  const items = screen.getAllByRole("listitem");
  expect(items.map((li) => li.textContent)).toEqual(["1.Chop.", "2.Fry."]);
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("edits a step in place", async () => {
  const user = userEvent.setup();
  render(<Harness editing={true} initial={["Chop.", "Fry."]} />);

  const second = screen.getByLabelText("Step 2");
  await user.clear(second);
  await user.type(second, "Fry until golden.");
  await user.tab();

  expect(currentSteps()).toEqual(["Chop.", "Fry until golden."]);
});

test("adds, moves and deletes steps", async () => {
  const user = userEvent.setup();
  render(<Harness editing={true} initial={["One", "Two"]} />);

  await user.click(screen.getByRole("button", { name: "+ Add step" }));
  await user.type(screen.getByLabelText("Step 3"), "Three");
  await user.tab();
  expect(currentSteps()).toEqual(["One", "Two", "Three"]);

  // Menu items sit in closed popovers, which jsdom reports as hidden.
  // Step 1 has no "Move up", so the first "Move down" belongs to it.
  const menuItem = (name: string) =>
    screen.getAllByRole("button", { name, hidden: true });
  await user.click(menuItem("Move down")[0]);
  expect(currentSteps()).toEqual(["Two", "One", "Three"]);
  expect(screen.getByLabelText("Step 1")).toHaveProperty("value", "Two");

  await user.click(menuItem("Delete")[2]);
  expect(currentSteps()).toEqual(["Two", "One"]);
});

test("pastes several steps at once after previewing them", async () => {
  const user = userEvent.setup();
  render(<Harness editing={true} initial={["Existing"]} />);

  await user.click(screen.getByRole("button", { name: "Paste steps" }));
  await user.click(screen.getByLabelText("Pasted steps"));
  await user.paste("1. Boil water.\n2. Add pasta.");

  expect(screen.getByText("This will add 2 steps:")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Add 2 steps" }));

  expect(currentSteps()).toEqual(["Existing", "Boil water.", "Add pasta."]);
  expect(screen.queryByLabelText("Pasted steps")).toBeNull();
});
