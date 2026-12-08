import { useCallback, useEffect, useState } from "react";

/** What's been ticked off while cooking one recipe, on this device. */
export type CookProgress = {
  doneSteps: number[];
  gotIngredients: number[];
};

type Stored = CookProgress & {
  // The steps the ticks refer to. Step ticks are by position, so if the
  // recipe's steps changed since, they no longer line up and are dropped.
  steps: string[];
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
    const stored = JSON.parse(raw) as Stored;
    const sameSteps =
      Array.isArray(stored.steps) &&
      stored.steps.length === steps.length &&
      stored.steps.every((step, i) => step === steps[i]);
    return {
      doneSteps: sameSteps ? (stored.doneSteps ?? []) : [],
      gotIngredients: stored.gotIngredients ?? [],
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
    localStorage.setItem(key, JSON.stringify({ ...progress, steps }));
  }
}

const toggle = (list: number[], value: number) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/**
 * Ticked-off steps and ingredients for cooking a recipe, kept in localStorage
 * so a reload or a locked screen doesn't lose your place.
 */
export function useCookProgress(recipeId: number, steps: string[]) {
  const [progress, setProgress] = useState(() =>
    loadCookProgress(recipeId, steps),
  );

  // The recipe may arrive (or change) after the first render.
  const stepsKey = JSON.stringify(steps);
  // biome-ignore lint/correctness/useExhaustiveDependencies: stepsKey stands in for steps
  useEffect(() => {
    setProgress(loadCookProgress(recipeId, steps));
  }, [recipeId, stepsKey]);

  const update = useCallback(
    (change: (prev: CookProgress) => CookProgress) => {
      setProgress((prev) => {
        const next = change(prev);
        saveCookProgress(recipeId, steps, next);
        return next;
      });
    },
    [recipeId, steps],
  );

  return {
    ...progress,
    toggleStep: (index: number) =>
      update((prev) => ({ ...prev, doneSteps: toggle(prev.doneSteps, index) })),
    toggleIngredient: (id: number) =>
      update((prev) => ({
        ...prev,
        gotIngredients: toggle(prev.gotIngredients, id),
      })),
    reset: () => update(() => EMPTY),
  };
}
