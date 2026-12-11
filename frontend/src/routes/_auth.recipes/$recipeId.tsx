import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import * as v from "valibot";
import {
  type Ingredient,
  useCreateIngredient,
  useIngredients,
} from "../../api/v1/ingredient.ts";
import { useAddMeal } from "../../api/v1/mealplans.ts";
import {
  type Recipe,
  type RecipeUpdate,
  type SourceDetails,
  type UnstoredRecipe,
  useAddRecipeIngredient,
  useRecipe,
  useRemoveRecipeIngredient,
  useUpdateRecipe,
} from "../../api/v1/recipes.ts";
import { useAddRecipe } from "../../api/v1/shoppinglists.ts";
import {
  RecipeContext,
  RecipeView,
} from "../../components/smart/recipeView.tsx";
import { humanize, parse } from "../../quantities.ts";

const RecipeSearch = v.object({
  editing: v.optional(v.boolean()),
});

export const Route = createFileRoute("/_auth/recipes/$recipeId")({
  component: RecipePage,
  validateSearch: RecipeSearch,
});

// Local edit-accumulator model: edits are collected client-side so we can
// preview them, then flushed to the v1 endpoints on save.
type Change =
  | { type: "name"; value: string }
  | { type: "tags"; value: string[] }
  | { type: "notes"; value: string }
  | { type: "duration"; value: string }
  | { type: "servings"; value: number | null }
  | { type: "steps"; value: string[] }
  | { type: "rating"; value: number }
  | { type: "source"; value: SourceDetails }
  | {
      type: "ingredients";
      value:
        | { type: "add"; id: number; quantity: string }
        | { type: "remove"; ingredient: number };
    };

function toUnstored(recipe: Recipe): UnstoredRecipe {
  const { ingredients, ...rest } = recipe;
  return {
    ...rest,
    ingredients: ingredients.map((ri) => ({
      ingredient: ri.ingredient,
      quantities: ri.quantities,
    })),
  };
}

function applyChanges(
  changes: Change[],
  base: UnstoredRecipe,
  knownIngredients: Ingredient[],
): UnstoredRecipe {
  let copy = structuredClone(base);
  for (const change of changes) {
    switch (change.type) {
      case "name":
        copy.name = change.value;
        break;
      case "tags":
        copy.tags = change.value;
        break;
      case "notes":
        copy.notes = change.value;
        break;
      case "duration":
        copy.duration = change.value;
        break;
      case "servings":
        copy.servings = change.value;
        break;
      case "steps":
        copy.steps = change.value;
        break;
      case "rating":
        copy.rating = change.value;
        break;
      case "source":
        copy = { ...copy, ...change.value };
        break;
      case "ingredients":
        if (change.value.type === "remove") {
          const id = change.value.ingredient;
          copy = {
            ...copy,
            ingredients: copy.ingredients.filter((i) => i.ingredient.id !== id),
          };
        } else {
          const add = change.value;
          const ingredient = knownIngredients.find((i) => i.id === add.id);
          if (ingredient) {
            copy = {
              ...copy,
              ingredients: [
                ...copy.ingredients,
                { ingredient, quantities: [parse(add.quantity)] },
              ],
            };
          }
        }
        break;
    }
  }
  return copy;
}

function RecipePage() {
  const navigate = useNavigate({ from: Route.fullPath });

  const { editing } = Route.useSearch();
  const { recipeId } = Route.useParams();
  const id = Number(recipeId);

  const recipeData = useRecipe(id);
  const ingredientData = useIngredients();

  const addMealToPlan = useAddMeal();
  const addRecipe = useAddRecipe();
  const updateRecipe = useUpdateRecipe();
  const addIngredient = useAddRecipeIngredient();
  const removeIngredient = useRemoveRecipeIngredient();
  const createIngredient = useCreateIngredient();

  const [changes, setChanges] = useState<Change[]>([]);

  const knownIngredients = ingredientData.data.ingredients;
  const recipe = applyChanges(
    changes,
    toUnstored(recipeData.data),
    knownIngredients,
  );

  // Translate the accumulated changes into v1 calls: field edits collapse into
  // a single recipe PUT, ingredient edits become add/remove calls.
  async function flushChanges() {
    const update: RecipeUpdate = { recipeId: id };
    let hasFieldChange = false;
    const ingredientOps: Array<() => Promise<unknown>> = [];

    for (const change of changes) {
      switch (change.type) {
        case "name":
          update.name = change.value;
          hasFieldChange = true;
          break;
        case "tags":
          update.tags = change.value;
          hasFieldChange = true;
          break;
        case "notes":
          update.notes = change.value;
          hasFieldChange = true;
          break;
        case "duration":
          update.duration = change.value;
          hasFieldChange = true;
          break;
        case "servings":
          update.servings = change.value;
          hasFieldChange = true;
          break;
        case "steps":
          update.steps = change.value;
          hasFieldChange = true;
          break;
        case "rating":
          update.rating = change.value;
          hasFieldChange = true;
          break;
        case "source":
          update.source = change.value;
          hasFieldChange = true;
          break;
        case "ingredients":
          if (change.value.type === "add") {
            const { id: ingredient_id, quantity } = change.value;
            ingredientOps.push(() =>
              addIngredient.mutateAsync({
                recipeId: id,
                ingredient_id,
                quantity,
              }),
            );
          } else {
            const ingredientId = change.value.ingredient;
            ingredientOps.push(() =>
              removeIngredient.mutateAsync({ recipeId: id, ingredientId }),
            );
          }
          break;
      }
    }

    if (hasFieldChange) {
      await updateRecipe.mutateAsync(update);
    }
    for (const op of ingredientOps) {
      await op();
    }
  }

  async function handleSave() {
    if (changes.length > 0 && editing) {
      await flushChanges();
      setChanges([]);
    }
    await navigate({ search: { editing: !editing } });
  }

  return (
    <RecipeContext.Provider
      value={{
        editing: editing || false,
      }}
    >
      <RecipeView
        recipe={recipe}
        onSave={() => {
          void handleSave();
        }}
        onCancel={() => {
          setChanges([]);
          navigate({ search: { editing: false } });
        }}
        onSetName={(name) => {
          setChanges((prev) => [...prev, { type: "name", value: name }]);
        }}
        onSetSource={(source) =>
          setChanges((prev) => [...prev, { type: "source", value: source }])
        }
        onSetTags={(tags) =>
          setChanges((prev) => [...prev, { type: "tags", value: tags }])
        }
        onSetRating={(rating) =>
          setChanges((prev) => [...prev, { type: "rating", value: rating }])
        }
        onSetDuration={(duration) =>
          setChanges((prev) => [...prev, { type: "duration", value: duration }])
        }
        onSetServings={(servings) =>
          setChanges((prev) => [...prev, { type: "servings", value: servings }])
        }
        onSetNote={(notes) =>
          setChanges((prev) => [...prev, { type: "notes", value: notes }])
        }
        onSetSteps={(steps) =>
          setChanges((prev) => [...prev, { type: "steps", value: steps }])
        }
        onAddedIngredient={(ingredient, quantity) => {
          setChanges((prev) => [
            ...prev,
            {
              type: "ingredients",
              value: {
                type: "add",
                id: ingredient.id,
                quantity: quantity,
              },
            },
          ]);
        }}
        onRemoveIngredient={(name) => {
          const ing = recipe.ingredients.find(
            (i) => i.ingredient.name === name,
          );
          if (ing) {
            setChanges((prev) => [
              ...prev,
              {
                type: "ingredients",
                value: {
                  type: "remove",
                  ingredient: ing.ingredient.id,
                },
              },
            ]);
          }
        }}
        onAddToMealPlan={(mealplan) => {
          addMealToPlan.mutate({
            mealplan,
            meal: { kind: "from_recipe", id, name: recipe.name },
          });
        }}
        onAddToShoppinglist={(shoppinglistId, quantities) => {
          addRecipe.mutate({ recipeId: id, shoppinglistId, quantities });
        }}
        onCook={(portions) =>
          navigate({
            to: "/recipes/$recipeId/cook",
            params: { recipeId },
            search: portions ? { portions } : {},
          })
        }
        onRenameIngredient={async (name, newName) => {
          const current = recipe.ingredients.find(
            (i) => i.ingredient.name === name,
          );
          const wanted = newName.trim();
          if (!current || !wanted || wanted === name) {
            return;
          }
          // Another ingredient by that name if there is one, else a new one;
          // the misread one is left alone, as other recipes may use it.
          const known = knownIngredients.find(
            (i) => i.name.toLowerCase() === wanted.toLowerCase(),
          );
          if (
            known &&
            recipe.ingredients.some((i) => i.ingredient.id === known.id)
          ) {
            toast.error(`${known.name} is already in this recipe.`);
            return;
          }
          const ingredient =
            known ??
            (await createIngredient.mutateAsync({ name: wanted, tags: [] }));
          setChanges((prev) => [
            ...prev,
            {
              type: "ingredients",
              value: { type: "remove", ingredient: current.ingredient.id },
            },
            {
              type: "ingredients",
              value: {
                type: "add",
                id: ingredient.id,
                quantity: humanize(current.quantities[0]),
              },
            },
          ]);
        }}
        onChangeQuantity={(name, quantity) => {
          const ing = recipe.ingredients.find(
            (i) => i.ingredient.name === name,
          );
          if (ing) {
            setChanges((prev) => [
              ...prev,
              {
                type: "ingredients",
                value: {
                  type: "remove",
                  ingredient: ing.ingredient.id,
                },
              },
              {
                type: "ingredients",
                value: {
                  type: "add",
                  id: ing.ingredient.id,
                  quantity: quantity,
                },
              },
            ]);
          }
        }}
      />
    </RecipeContext.Provider>
  );
}
