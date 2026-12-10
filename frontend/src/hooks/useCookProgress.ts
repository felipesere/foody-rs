import { useState } from "react";

/** What's been ticked off while cooking one recipe, on this device. */
export type CookProgress = {
  doneSteps: number[];
  gotIngredients: number[];
};

type Stored = CookProgress & {
  // The steps the ticks refer to (as JSON). Step ticks are by position, so if
  // the recipe's steps changed since, they no longer line up and are dropped.
  steps: string;
};

const EMPTY: CookProgress = { doneSteps: [], gotIngredients: [] };

export const cookProgressKey = (recipeId: number) => `foody:cook:${recipeId}`;

export function loadCookProgress(
  recipeId: number,
  steps: string[],
): CookProgress {
  try {
    const raw = localStorage.getItem(cookProgressKey(recipeId));
    if (!raw) {
      return EMPTY;
    }
    // Hand-edited or truncated storage shouldn't break cook mode.
    const stored: Partial<Stored> = JSON.parse(raw) ?? {};
    const numbers = (value: unknown) =>
      Array.isArray(value) ? value.filter(Number.isInteger) : [];
    return {
      doneSteps:
        stored.steps === JSON.stringify(steps) ? numbers(stored.doneSteps) : [],
      gotIngredients: numbers(stored.gotIngredients),
    };
  } catch {
    return EMPTY;
  }
}

function saveCookProgress(
  recipeId: number,
  steps: string[],
  progress: CookProgress,
) {
  const key = cookProgressKey(recipeId);
  if (progress.doneSteps.length === 0 && progress.gotIngredients.length === 0) {
    localStorage.removeItem(key);
  } else {
    const stored: Stored = { ...progress, steps: JSON.stringify(steps) };
    localStorage.setItem(key, JSON.stringify(stored));
  }
}

const toggle = (list: number[], value: number) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/**
 * Ticked-off steps and ingredients for cooking a recipe, kept in localStorage
 * so a reload or a locked screen doesn't lose your place. Progress is read
 * once on mount: remount (e.g. via `key`) when the recipe's steps change.
 */
export function useCookProgress(recipeId: number, steps: string[]) {
  const [progress, setProgress] = useState(() =>
    loadCookProgress(recipeId, steps),
  );

  const update = (next: CookProgress) => {
    setProgress(next);
    saveCookProgress(recipeId, steps, next);
  };

  return {
    ...progress,
    toggleStep: (index: number) =>
      update({ ...progress, doneSteps: toggle(progress.doneSteps, index) }),
    toggleIngredient: (id: number) =>
      update({
        ...progress,
        gotIngredients: toggle(progress.gotIngredients, id),
      }),
    reset: () => update(EMPTY),
  };
}
