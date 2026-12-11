import { Quantity } from "./api/v1/shoppinglists.ts";

/** A quantity as stored, e.g. "500g": also what Rails parses back. */
export function humanize(quantity: Quantity): string {
  if (quantity.text) {
    return quantity.text;
  }
  const unit = unitConversion[quantity.unit];
  return `${quantity.value}${unit}`;
}

/** A quantity to read, under 1 kg or 1 l in g or ml ("500g", not "0.5kg"). */
export function displayQuantity(quantity: Quantity): string {
  if (!quantity.value) {
    return humanize(quantity);
  }
  const [value, unit] = inSmallerUnit(quantity.value, quantity.unit);
  return humanize({ ...quantity, value, unit });
}

export function combineQuantities(quantities: Quantity[]): string {
  const totals: Record<string, number> = {};
  const arbitrary: Array<Quantity> = [];
  for (const quantity of quantities) {
    if (quantity.unit === "arbitrary") {
      arbitrary.push(quantity);
    } else {
      totals[quantity.unit] =
        (totals[quantity.unit] ?? 0) + (quantity.value || 0);
    }
  }
  // A total under 1 kg or 1 l joins the grams or millilitres: 800g and 0.3 kg
  // make "1100g", not "800g & 300g".
  for (const [unit, total] of Object.entries(totals)) {
    const [value, smaller] = inSmallerUnit(total, unit);
    if (smaller !== unit) {
      delete totals[unit];
      totals[smaller] = (totals[smaller] ?? 0) + value;
    }
  }
  const elements = Object.entries(totals).map(
    ([unit, total]) => `${total}${unitConversion[unit] || unit}`,
  );

  const allArbitraryOnes = arbitrary.map((q) => q.text) as string[];

  return elements.concat(allArbitraryOnes).join(" & ");
}

export function parse(raw: string): Quantity {
  const matches =
    / *(?<numerator>\d+\.?\d*) *\/? *(?<denominator>\d+\.?\d*)? *(?<unit>.+)?/.exec(
      raw,
    );
  if (!matches?.groups) {
    return {
      unit: "arbitrary",
      text: raw,
      value: null,
    };
  }
  const groups = matches.groups;
  const numerator = Number(groups.numerator);

  const denominator: number = Number(groups.denominator || "1");
  const unit = groups.unit;

  const value = numerator / denominator;
  if (!unit || unit === "x") {
    return {
      value,
      unit: "count",
      text: null,
    };
  }
  const properUnit = canonical(unit);

  if (!properUnit) {
    return {
      unit: "arbitrary",
      text: raw,
      value: null,
    };
  }

  return {
    value,
    unit: properUnit,
    text: null,
  };
}

function canonical(unit: string): string | undefined {
  return invertedUnit[unit];
}

function invert(input: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(input).map(([k, v]) => [v, k]));
}

const unitConversion: Record<string, string> = {
  gram: "g",
  grams: "g",
  kilogram: "kg",
  kilograms: "kg",
  millilitre: "ml",
  litre: "l",
  liter: "l",
  tablespoon: "tbsp",
  teaspoon: "tsp",
  cup: "cup",
  count: "x",
};

const invertedUnit = invert(unitConversion);

// Units weighed or measured in a jug, by symbol, with how recipes spell them
// in text ("1-2 litres"). Small amounts of them get 2 significant figures
// ("2.5g"), not the quarters that suit spoons, cups and counts; and under 1
// kg or 1 l read better in g or ml than as "0.15kg".
type Measured = {
  spellings: string;
  smaller?: { unit: string; symbol: string };
};
const MEASURED: Record<string, Measured> = {
  g: { spellings: "g|grams?" },
  kg: {
    spellings: "kg|kilos?|kilograms?|kilograme",
    smaller: { unit: "gram", symbol: "g" },
  },
  ml: { spellings: "ml|millilitres?" },
  l: {
    spellings: "l|litres?|liters?|litri|litru",
    smaller: { unit: "millilitre", symbol: "ml" },
  },
  dl: { spellings: "dl" },
  cl: { spellings: "cl" },
  oz: { spellings: "oz" },
  lb: { spellings: "lb" },
};
// The unit word after an amount in text, as [symbol, pattern].
const MEASURED_WORDS = Object.entries(MEASURED).map(
  ([symbol, { spellings }]) =>
    [symbol, new RegExp(String.raw`^(\s*)(?:${spellings})\b`, "i")] as const,
);

/** [value, unit], in g or ml instead of under 1 kg or l. */
function inSmallerUnit(value: number, unit: string): [number, string] {
  const smaller = MEASURED[unitConversion[unit]]?.smaller?.unit;
  return smaller && value > 0 && value < 1
    ? [Math.round(value * 1_000_000) / 1000, smaller]
    : [value, unit];
}

/** How much to multiply a recipe's quantities by to make `portions`
 * instead of the `servings` it's written for (1 when either is unknown). */
export function portionScale(
  servings: number | null,
  portions: number | null | undefined,
): number {
  return portions && servings ? portions / servings : 1;
}

// A number as written in a recipe: "2", "1.5", "1,5", "1/2" or "1 1/2".
const NUMBER = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?`;
// A leading amount, optionally a range: "2 cloves", "2-3 tbsp", "1 1/2 tins".
const LEADING_AMOUNT = new RegExp(
  String.raw`^\s*(${NUMBER})(?:(\s*(?:-|–|to)\s*)(${NUMBER}))?`,
);

function parseNumber(written: string): number {
  const [whole, fraction] = written.replace(",", ".").split(/\s+/);
  const value = (part: string) => {
    const [numerator, denominator] = part.split("/").map(Number);
    return denominator ? numerator / denominator : numerator;
  };
  return value(whole) + (fraction ? value(fraction) : 0);
}

/**
 * A quantity for `factor` times as many portions. Amounts are multiplied and
 * rounded to something you could weigh or spoon out. Free-text amounts ("2
 * cloves", "2-3 tbsp", "1 x 400g tin") have their leading amount scaled (both
 * ends of a range, each part of a sum like "2 tbsp + 1 tsp"), and ones
 * without a number ("a pinch", "to taste") are left alone. The text is
 * scaled even when there is a value too, as it's what humanize shows. Under
 * 1 kg or 1 l, amounts become g or ml.
 */
export function scaleQuantity(quantity: Quantity, factor: number): Quantity {
  if (factor === 1) {
    return quantity;
  }
  let { value, unit } = quantity;
  if (value !== null && value !== undefined) {
    [value, unit] = inSmallerUnit(value * factor, unit);
    value = roundAmount(value, unitConversion[unit] in MEASURED);
  }
  const text = quantity.text
    ? quantity.text
        .split(" + ")
        .map((part) => scaleText(part, factor))
        .join(" + ")
    : quantity.text;
  return { ...quantity, value, unit, text };
}

function scaleText(text: string, factor: number): string {
  const leading = LEADING_AMOUNT.exec(text);
  if (!leading) {
    return text;
  }
  const [written, from, separator, to] = leading;
  let rest = text.slice(written.length);
  let amounts = (to ? [from, to] : [from]).map(
    (number) => parseNumber(number) * factor,
  );
  const word = MEASURED_WORDS.find(([, pattern]) => pattern.test(rest));
  const smaller = word && MEASURED[word[0]].smaller;
  if (word && smaller && amounts.every((amount) => amount < 1)) {
    amounts = amounts.map((amount) => amount * 1000);
    rest = rest.replace(word[1], `$1${smaller.symbol}`);
  }
  const measured = word !== undefined;
  // Keep the recipe's decimal separator ("1,5 dl" -> "3 dl", "0,75 dl").
  const [low, high] = amounts.map((amount) => {
    const rounded = String(roundAmount(amount, measured));
    return written.includes(",") ? rounded.replace(".", ",") : rounded;
  });
  return (high === undefined ? low : `${low}${separator}${high}`) + rest;
}

function roundAmount(value: number, measured: boolean): number {
  if (value >= 100) {
    return Math.round(value / 5) * 5;
  }
  if (value >= 10) {
    return Math.round(value);
  }
  if (measured) {
    return Number(value.toPrecision(2));
  }
  // Spoons, cups and counts to the nearest quarter, never to zero.
  return Math.max(Math.round(value * 4) / 4, 0.25);
}
