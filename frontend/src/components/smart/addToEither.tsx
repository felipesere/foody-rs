import { toast } from "sonner";
import { useAddMeal } from "../../api/v1/mealplans.ts";
import type { Recipe } from "../../api/v1/recipes.ts";
import { useAddRecipe } from "../../api/v1/shoppinglists.ts";
import { Divider } from "../divider.tsx";
import { Popup } from "../popup.tsx";
import { PickMealplan } from "./addToMealplan.tsx";
import { PickShoppinglist } from "./addToShoppinglist.tsx";

type Props = {
  recipe: Pick<Recipe, "id" | "name">;
};

export function AddtoEither(props: Props) {
  const recipe = props.recipe;
  const addRecipe = useAddRecipe();
  const addMealToPlan = useAddMeal();

  const label = "Add";

  return (
    <Popup>
      <Popup.OpenButton
        label={label}
        className="px-2ch text-ink bg-control shadow"
      />
      <Popup.Pane>
        <p className={"pb-1lh font-bold"}>Shoppinglist</p>
        <PickShoppinglist
          onSelect={(shoppinglist) => {
            addRecipe.mutate(
              { shoppinglistId: shoppinglist.id, recipeId: recipe.id },
              {
                onSuccess: () =>
                  toast.success(
                    `Added ${recipe.name} to shopping list ${shoppinglist.name}`,
                  ),
              },
            );
          }}
        />
        <Divider />
        <p className={"pb-1lh font-bold"}>Mealplans</p>
        <PickMealplan
          onSelect={(mealPlan) => {
            addMealToPlan.mutate({
              mealplan: mealPlan,
              meal: { kind: "from_recipe", id: recipe.id, name: recipe.name },
            });
          }}
        />
      </Popup.Pane>
    </Popup>
  );
}
