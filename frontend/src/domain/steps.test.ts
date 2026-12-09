import { describe, expect, test } from "vitest";
import { splitSteps } from "./steps.ts";

describe("splitSteps", () => {
  test("numbered list, joining wrapped lines onto their step", () => {
    const text = [
      "1. Preheat the oven to 200C.",
      "2. Chop the onions finely and fry them",
      "   until golden, about 8 minutes.",
      "3) Add the garlic.",
    ].join("\n");

    expect(splitSteps(text)).toEqual([
      "Preheat the oven to 200C.",
      "Chop the onions finely and fry them until golden, about 8 minutes.",
      "Add the garlic.",
    ]);
  });

  test("'Step N' headings, with or without a separator", () => {
    const text = "Step 1: Boil water.\nStep 2 Add pasta.\nSTEP 3. Drain.";

    expect(splitSteps(text)).toEqual(["Boil water.", "Add pasta.", "Drain."]);
  });

  test("a 'Step N' heading on its own line takes the following text", () => {
    const text = "Step 1\nBoil water.\n\nStep 2\nAdd pasta.";

    expect(splitSteps(text)).toEqual(["Boil water.", "Add pasta."]);
  });

  test("drops a heading before a list", () => {
    expect(splitSteps("Method:\n\n1. Chop onions\n2. Fry them")).toEqual([
      "Chop onions",
      "Fry them",
    ]);
  });

  test("bulleted list", () => {
    expect(splitSteps("- Mix.\n* Knead.\n• Rest.")).toEqual([
      "Mix.",
      "Knead.",
      "Rest.",
    ]);
  });

  test("paragraphs separated by blank lines, joining wrapped lines", () => {
    const text =
      "Cream the butter\nand sugar.\n\n\nFold in the flour.\n  \nBake for 20 minutes.";

    expect(splitSteps(text)).toEqual([
      "Cream the butter and sugar.",
      "Fold in the flour.",
      "Bake for 20 minutes.",
    ]);
  });

  test("one step per line when there are no markers or blank lines", () => {
    expect(splitSteps("Mix.\nKnead.\r\nRest.")).toEqual([
      "Mix.",
      "Knead.",
      "Rest.",
    ]);
  });

  test("leaves quantities and ranges at the start of a step alone", () => {
    expect(
      splitSteps("1.5 cups of stock go in.\n10-15 minutes in the oven."),
    ).toEqual(["1.5 cups of stock go in.", "10-15 minutes in the oven."]);
  });

  test("ignores empty input", () => {
    expect(splitSteps("")).toEqual([]);
    expect(splitSteps("  \n\n ")).toEqual([]);
  });
});
