import { type Ingredient, useIngredients } from "../../api/v1/ingredient.ts";
import type { DropdownProps } from "../dropdown.tsx";
import { Dropdown } from "../dropdown.tsx";
import { QueryBoundary } from "../queryBoundary.tsx";

type FindIngredientProps = {
  placeholder: string;
  onIngredient: DropdownProps<Ingredient>["onSelectedItem"];
  onNewIngredient?: DropdownProps<Ingredient>["onNewItem"];
  ref?: DropdownProps<Ingredient>["ref"];
  className?: string;
};

export function FindIngredient(props: FindIngredientProps) {
  return (
    <QueryBoundary what="ingredients">
      <IngredientDropdown {...props} />
    </QueryBoundary>
  );
}

function IngredientDropdown(props: FindIngredientProps) {
  const ingredients = useIngredients();

  const extraProps = {
    ...(props.onNewIngredient ? { onNewItem: props.onNewIngredient } : {}),
    ...(props.ref ? { ref: props.ref } : {}),
  };

  return (
    <Dropdown
      placeholder={props.placeholder}
      items={ingredients.data.ingredients}
      dropdownClassnames={
        props.className ?? "border-muted border-solid border-2"
      }
      onSelectedItem={props.onIngredient}
      {...extraProps}
    />
  );
}
