import { expect, test } from "vitest";
import {
  combineQuantities,
  displayQuantity,
  humanize,
  scaleQuantity,
} from "./quantities.ts";

test.each([
  {
    name: "grams",
    q: { unit: "gram", value: 400, text: null },
    factor: 1.5,
    want: "600g",
  },
  {
    name: "rounds large amounts to 5",
    q: { unit: "gram", value: 400, text: null },
    factor: 1 / 3,
    want: "135g",
  },
  {
    name: "rounds mid amounts to whole",
    q: { unit: "millilitre", value: 50, text: null },
    factor: 0.25,
    want: "13ml",
  },
  {
    name: "spoons to quarters",
    q: { unit: "tablespoon", value: 1, text: null },
    factor: 1 / 3,
    want: "0.25tbsp",
  },
  {
    name: "counts",
    q: { unit: "count", value: 3, text: null },
    factor: 0.5,
    want: "1.5x",
  },
  {
    name: "leading number in text",
    q: { unit: "arbitrary", value: null, text: "2 cloves" },
    factor: 2,
    want: "4 cloves",
  },
  {
    name: "fraction in text",
    q: { unit: "arbitrary", value: null, text: "1/2 lemon" },
    factor: 3,
    want: "1.5 lemon",
  },
  {
    name: "tin size untouched",
    q: { unit: "arbitrary", value: null, text: "1 x 400g tin" },
    factor: 2,
    want: "2 x 400g tin",
  },
  {
    name: "no number",
    q: { unit: "arbitrary", value: null, text: "a pinch" },
    factor: 2,
    want: "a pinch",
  },
  {
    name: "both ends of a range",
    q: { unit: "arbitrary", value: null, text: "2-3 cloves" },
    factor: 2,
    want: "4-6 cloves",
  },
  {
    name: "spaced range",
    q: { unit: "arbitrary", value: null, text: "200 - 250 g" },
    factor: 0.5,
    want: "100 - 125 g",
  },
  {
    name: "mixed fraction",
    q: { unit: "arbitrary", value: null, text: "1 1/2 tins" },
    factor: 2,
    want: "3 tins",
  },
  {
    name: "decimal comma",
    q: { unit: "arbitrary", value: null, text: "1,5 dl" },
    factor: 0.5,
    want: "0,75 dl",
  },
  {
    name: "under a kilogram in grams",
    q: { unit: "kilogram", value: 0.3, text: null },
    factor: 0.5,
    want: "150g",
  },
  {
    name: "under a litre in millilitres",
    q: { unit: "litre", value: 0.2, text: null },
    factor: 0.5,
    want: "100ml",
  },
  {
    name: "kilograms from one up",
    q: { unit: "kilogram", value: 1, text: null },
    factor: 1.5,
    want: "1.5kg",
  },
  {
    name: "small grams to 2 significant figures",
    q: { unit: "gram", value: 7, text: null },
    factor: 1 / 3,
    want: "2.3g",
  },
  {
    name: "under a kilogram in text in grams",
    q: { unit: "arbitrary", value: null, text: "0,3 kg" },
    factor: 0.5,
    want: "150 g",
  },
  {
    name: "a range under a litre in text in millilitres",
    q: { unit: "arbitrary", value: null, text: "1-2 litres stock" },
    factor: 0.25,
    want: "250-500 ml stock",
  },
  {
    name: "each part of a sum",
    q: { unit: "arbitrary", value: null, text: "2 tbsp + 1 tsp" },
    factor: 2,
    want: "4 tbsp + 2 tsp",
  },
  {
    name: "text shown alongside a value",
    q: { unit: "arbitrary", value: 2, text: "2 cloves" },
    factor: 2,
    want: "4 cloves",
  },
])("$name", ({ q, factor, want }) => {
  expect(humanize(scaleQuantity(q, factor))).toEqual(want);
});

test("leaves quantities alone at the written number of servings", () => {
  const q = { unit: "gram", value: 133.3, text: null };
  expect(scaleQuantity(q, 1)).toBe(q);
});

test.each([
  { q: { unit: "kilogram", value: 0.5, text: null }, want: "500g" },
  { q: { unit: "litre", value: 0.25, text: null }, want: "250ml" },
  { q: { unit: "kilogram", value: 1.5, text: null }, want: "1.5kg" },
  { q: { unit: "arbitrary", value: null, text: "0.5 kg" }, want: "0.5 kg" },
])("shows $q.value $q.unit as $want", ({ q, want }) => {
  expect(displayQuantity(q)).toEqual(want);
});

test("writes a quantity as stored, for saving and editing", () => {
  expect(humanize({ unit: "kilogram", value: 0.5, text: null })).toEqual(
    "0.5kg",
  );
});

test("scales kilos in text like kg", () => {
  const q = { unit: "arbitrary", value: null, text: "7 kilos potatoes" };
  expect(humanize(scaleQuantity(q, 1 / 3))).toEqual("2.3 kilos potatoes");
});

test.each([
  {
    name: "a kilogram total under 1 joins the grams",
    qs: [
      { unit: "gram", value: 800, text: null },
      { unit: "kilogram", value: 0.3, text: null },
    ],
    want: "1100g",
  },
  {
    name: "kilograms under 1 in grams",
    qs: [
      { unit: "kilogram", value: 0.5, text: null },
      { unit: "kilogram", value: 0.25, text: null },
    ],
    want: "750g",
  },
  {
    name: "kilograms from 1 up stay kilograms",
    qs: [
      { unit: "kilogram", value: 0.6, text: null },
      { unit: "kilogram", value: 0.6, text: null },
    ],
    want: "1.2kg",
  },
])("combines $name", ({ qs, want }) => {
  expect(combineQuantities(qs)).toEqual(want);
});
