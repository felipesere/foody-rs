import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { TimeoutError } from "ky";
import { toast } from "sonner";
import * as v from "valibot";
import { humanize } from "../../quantities.ts";
import { apiErrorMessage, http, useApiMutation } from "./index.ts";
import { TagsSchema } from "./ingredient.ts";
import { IngredientSchema, QuantitySchema } from "./shoppinglists.ts";

const RecipeIngredientSchema = v.strictObject({
  kind: v.literal("recipe_ingredient"),
  id: v.number(),
  ingredient: IngredientSchema,
  quantities: v.array(QuantitySchema),
});

export type RecipeIngredient = v.InferOutput<typeof RecipeIngredientSchema>;

export const RecipesBaseSchema = v.strictObject({
  kind: v.literal("recipe"),
  id: v.number(),
  name: v.string(),
  tags: v.array(v.string()),
  rating: v.nullable(v.number()),
  notes: v.nullable(v.string()),
  duration: v.nullable(v.string()),
  /** Portions the recipe makes as written; null when nobody has said. */
  servings: v.nullable(v.number()),
  steps: v.array(v.string()),
  ingredients: v.array(RecipeIngredientSchema),
});

// The source-discriminated fields, mirroring exactly what the backend
// serializes (every recipe carries title/page/url/author, with nulls for the fields
// that don't apply to its source). RecipeSchema and SourceSchema are both built
// from these so the two can never drift apart.
const BookSourceSchema = v.strictObject({
  source: v.literal("book"),
  title: v.string(),
  page: v.number(),
  url: v.null(),
  author: v.null(),
});

const WebsiteSourceSchema = v.strictObject({
  source: v.literal("website"),
  title: v.null(),
  page: v.null(),
  url: v.string(),
  author: v.null(),
});

// A recipe written into Foody itself, optionally crediting the person it came
// from (e.g. a handed-down family recipe).
const ManualSourceSchema = v.strictObject({
  source: v.literal("manual"),
  title: v.null(),
  page: v.null(),
  url: v.null(),
  author: v.nullable(v.string()),
});

export const SourceSchema = v.variant("source", [
  BookSourceSchema,
  WebsiteSourceSchema,
  ManualSourceSchema,
]);

export type SourceDetails = v.InferOutput<typeof SourceSchema>;

const BookSchema = v.object({
  ...BookSourceSchema.entries,
  ...RecipesBaseSchema.entries,
});

const WebsiteSchema = v.object({
  ...WebsiteSourceSchema.entries,
  ...RecipesBaseSchema.entries,
});

const ManualSchema = v.object({
  ...ManualSourceSchema.entries,
  ...RecipesBaseSchema.entries,
});

export const RecipeSchema = v.variant("source", [
  BookSchema,
  WebsiteSchema,
  ManualSchema,
]);

export type Recipe = v.InferOutput<typeof RecipeSchema>;

export const RecipesSchema = v.strictObject({
  recipes: v.array(RecipeSchema),
});

// An ingredient + its quantities within a recipe that hasn't been stored yet:
// a RecipeIngredient without the stored-only join fields.
export type QuantifiedIngredient = Omit<RecipeIngredient, "id" | "kind">;

type DistributiveOmit<T, K extends keyof T> = T extends any
  ? Omit<T, K>
  : never;

export type UnstoredRecipe = DistributiveOmit<Recipe, "id" | "ingredients"> & {
  ingredients: QuantifiedIngredient[];
};

export function useRecipes() {
  return useSuspenseQuery({
    queryKey: ["recipes"],
    queryFn: async () =>
      v.parse(RecipesSchema, await http.get("api/v1/recipes").json()),
  });
}

export function useRecipe(id: number) {
  return useSuspenseQuery({
    queryKey: ["recipe", id],
    queryFn: async () =>
      v.parse(RecipeSchema, await http.get(`api/v1/recipes/${id}`).json()),
  });
}

export function useRecipeTags() {
  return useSuspenseQuery({
    queryKey: ["recipes_tags"],
    queryFn: async () =>
      v.parse(TagsSchema, await http.get("api/v1/recipes/tags").json()),
  });
}

export function useCreateRecipe(navigate: (id: number) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: UnstoredRecipe) => {
      const recipe = {
        name: vars.name,
        tags: vars.tags,
        rating: vars.rating,
        notes: vars.notes,
        duration: vars.duration,
        servings: vars.servings,
        steps: vars.steps,
        ...sourcePayload(vars),
      };
      // Rails parses each quantity from a string (e.g. "500g"), so re-render
      // the parsed Quantity back into that form.
      const ingredients = vars.ingredients.map((qi) => ({
        ingredient_id: qi.ingredient.id,
        quantity: humanize(qi.quantities[0]),
      }));
      return v.parse(
        RecipeSchema,
        await http
          .post("api/v1/recipes", { json: { recipe, ingredients } })
          .json(),
      );
    },
    onSuccess: async (data, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["recipes"] });
      queryClient.setQueryData(["recipe", data.id], data);
      toast(`Created "${vars.name}"`);
      navigate(data.id);
    },
  });
}

// Rails' recipes#create/#update read `params.require(:recipe)` and name the
// source columns book_title / book_page / website_url / author. The schema already pins
// the fields a source doesn't use to null, so they map across one-to-one.
function sourcePayload(details: SourceDetails) {
  return {
    source: details.source,
    book_title: details.title,
    book_page: details.page,
    website_url: details.url,
    author: details.author,
  };
}

export type RecipeUpdate = {
  recipeId: number;
  name?: string;
  notes?: string;
  tags?: string[];
  rating?: number;
  duration?: string;
  servings?: number | null;
  steps?: string[];
  source?: SourceDetails;
};

export function useUpdateRecipe() {
  return useApiMutation({
    mutationFn: async (vars: RecipeUpdate) => {
      const { recipeId, source, ...rest } = vars;
      const recipe = { ...rest, ...(source ? sourcePayload(source) : {}) };
      return v.parse(
        RecipeSchema,
        await http
          .put(`api/v1/recipes/${recipeId}`, { json: { recipe } })
          .json(),
      );
    },
    invalidates: (vars) => [["recipe", vars.recipeId], ["recipes"]],
    onSuccess: (data) => {
      toast(`Updated "${data.name}"`);
    },
  });
}

/**
 * "Add from photo": the backend reads the photos' text (OCR, on the server)
 * and stores the recipe it finds, so this resolves to the new, stored recipe.
 */
export function useCreateRecipeFromPhotos(navigate: (id: number) => void) {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: async (photos: Blob[]) => {
      const body = new FormData();
      photos.forEach((photo, i) => {
        body.append("images[]", photo, `photo-${i + 1}.jpg`);
      });
      try {
        return v.parse(
          RecipeSchema,
          await http
            // OCR takes a while on a small server; ky's default 10s isn't enough.
            .post("api/v1/recipes/from_photos", { body, timeout: 180_000 })
            .json(),
        );
      } catch (error) {
        throw new Error(
          error instanceof TimeoutError
            ? "Reading the photo took too long; try again."
            : apiErrorMessage(error),
        );
      }
    },
    invalidates: () => [["recipes"], ["ingredients"]],
    onSuccess: (data) => {
      queryClient.setQueryData(["recipe", data.id], data);
      navigate(data.id);
    },
  });
}

export function useDeleteRecipe() {
  return useApiMutation({
    mutationFn: (recipe: Pick<Recipe, "id" | "name">) =>
      http.delete(`api/v1/recipes/${recipe.id}`),
    invalidates: (recipe) => [["recipe", recipe.id], ["recipes"]],
    onSuccess: (_data, recipe) => {
      toast(`Deleted "${recipe.name}"`);
    },
  });
}

export function useAddRecipeIngredient() {
  return useApiMutation({
    mutationFn: (vars: {
      recipeId: number;
      ingredient_id: number;
      quantity: string;
    }) =>
      http.post(`api/v1/recipes/${vars.recipeId}/ingredients`, {
        json: { ingredient_id: vars.ingredient_id, quantity: vars.quantity },
      }),
    invalidates: (vars) => [["recipe", vars.recipeId], ["recipes"]],
  });
}

export function useRemoveRecipeIngredient() {
  return useApiMutation({
    mutationFn: (vars: { recipeId: number; ingredientId: number }) =>
      http.delete(
        `api/v1/recipes/${vars.recipeId}/ingredients/${vars.ingredientId}`,
      ),
    invalidates: (vars) => [["recipe", vars.recipeId], ["recipes"]],
  });
}
