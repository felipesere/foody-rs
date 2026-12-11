import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { useState } from "react";
import { UnstoredRecipe, useCreateRecipe } from "../../api/v1/recipes.ts";
import {
  RecipeContext,
  RecipeView,
} from "../../components/smart/recipeView.tsx";
import { parse } from "../../quantities.ts";

export const Route = createFileRoute("/_auth/recipes/new")({
  component: NewRecipePage,
});

function NewRecipePage() {
  const [recipe, setRecipe] = useState<UnstoredRecipe>({
    kind: "recipe",
    ingredients: [],
    name: "",
    source: "manual",
    title: null,
    page: null,
    url: null,
    author: null,
    rating: 0,
    tags: [],
    notes: "",
    duration: null,
    servings: null,
    steps: [],
  });
  const navigate = useNavigate({ from: "/recipes/new" });

  const newRecipe = useCreateRecipe((id) =>
    navigate({ to: "/recipes/$recipeId", params: { recipeId: `${id}` } }),
  );

  return (
    <RecipeContext.Provider value={{ editing: true }}>
      <RecipeView
        onSave={() => {
          newRecipe.mutate(recipe);
        }}
        onCancel={() => navigate({ to: "/recipes" })}
        recipe={recipe}
        onSetName={(name) => setRecipe((prev) => ({ ...prev, name }))}
        onSetSource={(source) => setRecipe((prev) => ({ ...prev, ...source }))}
        onSetTags={(tags) => setRecipe((prev) => ({ ...prev, tags }))}
        onSetRating={(rating) => setRecipe((prev) => ({ ...prev, rating }))}
        onSetDuration={(duration) =>
          setRecipe((prev) => ({ ...prev, duration }))
        }
        onSetServings={(servings) =>
          setRecipe((prev) => ({ ...prev, servings }))
        }
        onSetNote={(notes) => setRecipe((prev) => ({ ...prev, notes }))}
        onSetSteps={(steps) => setRecipe((prev) => ({ ...prev, steps }))}
        onAddedIngredient={(ingredient, quantity) => {
          setRecipe((prev) => ({
            ...prev,
            ingredients: [
              ...prev.ingredients,
              {
                ingredient,
                quantities: [parse(quantity)],
              },
            ],
          }));
        }}
        onRemoveIngredient={(name) => {
          setRecipe((prev) => ({
            ...prev,
            ingredients: prev.ingredients.filter(
              (i) => i.ingredient.name !== name,
            ),
          }));
        }}
        onChangeQuantity={(name, quantity) => {
          setRecipe((prev) => ({
            ...prev,
            ingredients: prev.ingredients.map((i) => {
              if (i.ingredient.name === name) {
                const q = parse(quantity);
                return { ...i, quantities: [q] };
              }
              return i;
            }),
          }));
        }}
      />
    </RecipeContext.Provider>
  );
}
