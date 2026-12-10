import classnames from "classnames";
import { useRef, useState } from "react";
import {
  type Ingredient,
  useCreateIngredient,
} from "../../api/v1/ingredient.ts";
import { Quantity } from "../../api/v1/shoppinglists.ts";
import { parse } from "../../quantities.ts";
import { FindIngredient } from "./findIngredient.tsx";

export type SelectIngredientWithQuantityProps = {
  onIngredient: (i: Ingredient, q: Quantity, raw: string) => void;
  className?: string;
  // Styles both text fields, so a page can match its other inputs.
  inputClassName?: string;
};

export function SelectIngredientWithQuantity(
  props: SelectIngredientWithQuantityProps,
) {
  const [selectedIngredient, setSelectedIngredient] = useState<
    Ingredient | undefined
  >(undefined);

  const [newIngredientName, setNewIngredientName] = useState<
    string | undefined
  >(undefined);

  const [quantity, setQuantity] = useState<
    | {
        raw: string;
        quantity: Quantity;
      }
    | undefined
  >(undefined);

  const newIngredient = useCreateIngredient();

  const ingredientRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      className={classnames(
        props.className,
        "flex flex-row items-center gap-2ch",
      )}
    >
      <FindIngredient
        placeholder={"ingredient..."}
        className={classnames(
          props.inputClassName ?? "border-muted border-solid border-2",
          "flex-1 min-w-0",
        )}
        onIngredient={(v) => {
          setSelectedIngredient(v);
          setNewIngredientName(undefined);
        }}
        onNewIngredient={(v) => {
          setSelectedIngredient(undefined);
          setNewIngredientName(v);
        }}
        ref={ingredientRef}
      />
      <input
        type={"text"}
        name={"new_quantity"}
        data-testid="new-quantity"
        placeholder={"e.g. 200g"}
        className={classnames(props.inputClassName, "w-12ch flex-none")}
        value={quantity?.raw || ""}
        onChange={(e) => {
          const raw = e.target.value;
          const quantity = parse(raw);
          setQuantity({
            raw,
            quantity,
          });
        }}
      />
      <button
        className={"px-1ch flex-none"}
        type={"button"}
        disabled={!((selectedIngredient || newIngredientName) && quantity)}
        onClick={() => {
          if (quantity === undefined) {
            return;
          }

          if (selectedIngredient) {
            props.onIngredient(
              selectedIngredient,
              quantity.quantity,
              quantity.raw,
            );
          }

          if (newIngredientName) {
            newIngredient
              .mutateAsync({
                name: newIngredientName,
                tags: [],
              })
              .then((ingredient) => {
                props.onIngredient(ingredient, quantity.quantity, quantity.raw);
              });
          }

          setQuantity(undefined);
          ingredientRef.current?.focus();
        }}
      >
        Add
      </button>
    </div>
  );
}
