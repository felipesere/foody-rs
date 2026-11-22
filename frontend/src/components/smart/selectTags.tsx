import {
  Ingredient,
  useIngredientTags,
  useUpdateIngredient,
} from "../../api/v1/ingredient.ts";
import type { Shoppinglist } from "../../api/v1/shoppinglists.ts";
import { MultiSelect } from "../multiselect.tsx";
import { QueryBoundary } from "../queryBoundary.tsx";

type SelectTagsProps = {
  ingredientId: Ingredient["id"];
  currentTags: string[];
  shoppinglistId?: Shoppinglist["id"];
};

export function SelectTags(props: SelectTagsProps) {
  return (
    <QueryBoundary what="tags">
      <TagMultiSelect {...props} />
    </QueryBoundary>
  );
}

function TagMultiSelect(props: SelectTagsProps) {
  const knownTags = useIngredientTags().data;
  const updateIngredient = useUpdateIngredient();

  return (
    <MultiSelect
      label={"Select tags"}
      selected={props.currentTags}
      items={knownTags.tags}
      onItemsSelected={(tags) => {
        updateIngredient.mutate({
          ingredient_id: props.ingredientId,
          fields: {
            tags,
          },
        });
      }}
      newItemPlaceholder={"New tag..."}
      onNewItem={(value) => {
        updateIngredient.mutate({
          ingredient_id: props.ingredientId,
          fields: {
            tags: [...props.currentTags, value],
          },
        });
      }}
    />
  );
}
