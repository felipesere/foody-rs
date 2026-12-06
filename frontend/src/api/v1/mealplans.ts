import { useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import * as v from "valibot";
import { http, TimestampSchema, useApiMutation } from "./index.ts";

const FromRecipe = v.strictObject({
  kind: v.literal("from_recipe"),
  id: v.number(),
});

const Untracked = v.strictObject({
  kind: v.literal("untracked"),
  name: v.string(),
});

const MealKind = v.union([FromRecipe, Untracked]);

export type MealDetails = v.InferOutput<typeof MealKind>;

const MealSchema = v.strictObject({
  kind: v.literal("mealplan_meal"),
  id: v.number(),
  details: MealKind,
  section: v.nullable(v.string()),
  is_cooked: v.boolean(),
  created_at: TimestampSchema,
});

export type Meal = v.InferOutput<typeof MealSchema>;

export const MealplanSchema = v.strictObject({
  kind: v.literal("mealplan"),
  id: v.number(),
  name: v.string(),
  created_at: TimestampSchema,
  meals: v.array(MealSchema),
});

export type Mealplan = v.InferOutput<typeof MealplanSchema>;

export const MealplansSchema = v.strictObject({
  mealplans: v.array(MealplanSchema),
});

export function useMealplans() {
  return useSuspenseQuery({
    queryKey: ["mealplans"],
    queryFn: async () => {
      const parsed = v.parse(
        MealplansSchema,
        await http.get("api/v1/mealplans").json(),
      );
      for (const plan of parsed.mealplans) {
        plan.meals.sort((a, b) => a.id - b.id);
      }
      return parsed;
    },
  });
}

export function useCreateMealplan() {
  return useApiMutation({
    mutationFn: async (vars: { name: string; keepUncooked: boolean }) =>
      v.parse(
        MealplanSchema,
        await http
          .post("api/v1/mealplans", {
            json: { name: vars.name, keep_uncooked: vars.keepUncooked },
          })
          .json(),
      ),
    invalidates: ["mealplans"],
  });
}

export function useDeleteMealplan() {
  return useApiMutation({
    mutationFn: (vars: { mealplanId: number }) =>
      http.delete(`api/v1/mealplans/${vars.mealplanId}`),
    invalidates: ["mealplans"],
  });
}

export function useClearMealplan() {
  return useApiMutation({
    mutationFn: (vars: { mealplanId: number }) =>
      http.post(`api/v1/mealplans/${vars.mealplanId}/clear`),
    invalidates: ["mealplans"],
  });
}

/** A meal as the caller knows it: the name is only used to tell the user what
 * was added; the API gets the `details` derived from it. */
export type NamedMeal =
  | { kind: "from_recipe"; id: number; name: string }
  | { kind: "untracked"; name: string };

export function useAddMeal() {
  return useApiMutation({
    mutationFn: ({
      mealplan,
      meal,
      section,
    }: {
      mealplan: Pick<Mealplan, "id" | "name">;
      meal: NamedMeal;
      section?: string;
    }) => {
      const details: MealDetails =
        meal.kind === "from_recipe"
          ? { kind: "from_recipe", id: meal.id }
          : { kind: "untracked", name: meal.name };
      return http.post(`api/v1/mealplans/${mealplan.id}/meals`, {
        json: { details, section },
      });
    },
    invalidates: ["mealplans"],
    // The only place that announces an added meal; callers must not toast too.
    onSuccess: (_data, { meal, mealplan }) => {
      toast.success(`Added ${meal.name} to mealplan ${mealplan.name}`);
    },
  });
}

export function useUpdateMeal() {
  return useApiMutation({
    mutationFn: (vars: {
      mealplanId: number;
      mealId: number;
      fields: { is_cooked?: boolean; section?: string };
    }) =>
      http.put(`api/v1/mealplans/${vars.mealplanId}/meals/${vars.mealId}`, {
        json: vars.fields,
      }),
    invalidates: ["mealplans"],
  });
}

export function useDeleteMeal() {
  return useApiMutation({
    mutationFn: (vars: { mealplanId: number; mealId: number }) =>
      http.delete(`api/v1/mealplans/${vars.mealplanId}/meals/${vars.mealId}`),
    invalidates: ["mealplans"],
  });
}

export function useAddPlanToShoppinglist() {
  return useApiMutation({
    mutationFn: ({
      mealplan,
      shoppinglist,
    }: {
      mealplan: Pick<Mealplan, "id" | "name">;
      shoppinglist: { id: number; name: string };
    }) =>
      http.post(
        `api/v1/mealplans/${mealplan.id}/shoppinglists/${shoppinglist.id}`,
      ),
    invalidates: ({ shoppinglist }) => [
      ["mealplans"],
      ["shoppinglist", shoppinglist.id],
    ],
    onSuccess: (_data, { mealplan, shoppinglist }) => {
      toast.success(
        `Added mealplan ${mealplan.name} to shoppinglist ${shoppinglist.name}`,
      );
    },
  });
}
