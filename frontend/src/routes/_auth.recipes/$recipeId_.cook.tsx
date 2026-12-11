import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as v from "valibot";
import { useRecipe } from "../../api/v1/recipes.ts";
import { CookMode } from "../../components/smart/cookMode.tsx";

// `$recipeId_` keeps this a sibling of the recipe page rather than nesting it.
const CookSearch = v.object({
  // Portions picked on the recipe page's slider.
  portions: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
});

export const Route = createFileRoute("/_auth/recipes/$recipeId_/cook")({
  component: CookPage,
  validateSearch: CookSearch,
});

function CookPage() {
  const params = Route.useParams();
  const { portions } = Route.useSearch();
  const recipe = useRecipe(Number(params.recipeId));
  const navigate = useNavigate();

  if (recipe.isError) {
    return <p className="content-grid">Failed to load the recipe.</p>;
  }
  if (!recipe.data) {
    return <p className="content-grid">Loading...</p>;
  }
  return (
    <CookMode
      // Progress is read on mount; start afresh if the steps are edited.
      key={JSON.stringify(recipe.data.steps)}
      recipe={recipe.data}
      portions={portions}
      onBack={() =>
        navigate({
          to: "/recipes/$recipeId",
          params: { recipeId: params.recipeId },
        })
      }
    />
  );
}
