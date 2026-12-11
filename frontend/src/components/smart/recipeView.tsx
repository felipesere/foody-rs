import classNames from "classnames";
import { createContext, useContext, useState } from "react";
import { toast } from "sonner";
import type { Mealplan } from "../../api/v1/mealplans.ts";
import {
  type SourceDetails,
  UnstoredRecipe,
  useRecipes,
  useRecipeTags,
} from "../../api/v1/recipes.ts";
import type { Quantity, Shoppinglist } from "../../api/v1/shoppinglists.ts";

/** The ingredient shape carried by an unstored recipe's ingredient list. */
type IngredientInput = UnstoredRecipe["ingredients"][number]["ingredient"];

import { orderByAisles } from "../../domain/orderByAisle.ts";
import {
  displayQuantity,
  humanize,
  portionScale,
  scaleQuantity,
} from "../../quantities.ts";
import { Button } from "../button.tsx";
import { ButtonGroup } from "../buttonGroup.tsx";
import { DeleteIcon } from "../deleteButton.tsx";
import { Divider } from "../divider.tsx";
import { DottedLine } from "../dottedLine.tsx";
import { Dropdown } from "../dropdown.tsx";
import { editableFieldClass } from "../editableField.ts";
import { Labeled } from "../Labeled.tsx";
import { QueryBoundary } from "../queryBoundary.tsx";
import { EditableTag } from "../tags.tsx";
import { AddToMealPlan } from "./addToMealplan.tsx";
import { AddToShoppinglist } from "./addToShoppinglist.tsx";
import { RecipeSteps } from "./recipeSteps.tsx";
import { SelectIngredientWithQuantity } from "./selectIngredientWithQuantity.tsx";

export const RecipeContext = createContext({
  editing: false,
});

type RecipeViewProps = {
  recipe: UnstoredRecipe;
  onSave: (isEditing: boolean) => void;
  onCancel: () => void;
  onSetName: (name: string) => void;
  onSetSource: (source: SourceDetails) => void;
  onSetRating: (rating: number) => void;
  onSetTags: (tags: string[]) => void;
  // TODO: string here sucks...
  onAddedIngredient: (ingredient: IngredientInput, quantity: string) => void;
  onRemoveIngredient: (name: IngredientInput["name"]) => void;
  onChangeQuantity: (name: IngredientInput["name"], quantity: string) => void;
  // Swap a recipe's ingredient for the one called `newName` (e.g. fixing a
  // name OCR misread). Without it, names can't be edited.
  onRenameIngredient?: (name: IngredientInput["name"], newName: string) => void;
  onSetNote: (notes: string) => void;
  onSetDuration: (duration: string) => void;
  onSetServings: (servings: number | null) => void;
  onSetSteps: (steps: string[]) => void;
  // With the amounts shown when they're scaled for other portions.
  onAddToShoppinglist?: (
    shoppinglistId: Shoppinglist["id"],
    quantities?: Array<Quantity & { ingredient_id: number }>,
  ) => void;
  onAddToMealPlan?: (mealplan: Pick<Mealplan, "id" | "name">) => void;
  /** Only offered for stored recipes; shown once the recipe has steps.
   * Gets the number of portions picked on the slider (null if unscaled). */
  onCook?: (portions: number | null) => void;
};

export function RecipeView(props: RecipeViewProps) {
  const { editing } = useContext(RecipeContext);

  const recipe = props.recipe;

  const allRecipeTags = useRecipeTags();
  // Set while a chosen book/website source is missing fields.
  const [sourceProblem, setSourceProblem] = useState<string | null>(null);
  // Portions picked on the slider; null means "as written".
  const [portions, setPortions] = useState<number | null>(null);
  const scale = editing ? 1 : portionScale(recipe.servings, portions);

  return (
    <div className="content-grid space-y-1ch pb-10lh">
      <div className={"grid gap-x-2ch gap-y-1lh grid-cols-1 md:grid-cols-2"}>
        {/* left or top */}
        <div className={"flex flex-col gap-1ch"}>
          <Name value={recipe.name} onBlur={props.onSetName} />
          <ShowSource
            // Remount when entering/leaving edit mode, so a cancelled choice
            // doesn't linger in the picker's local state.
            key={String(editing)}
            recipe={recipe}
            onBlur={props.onSetSource}
            onIncomplete={setSourceProblem}
          />
          <div className={"flex flex-row gap-2ch"}>
            <p>Rating:</p>{" "}
            <Stars rating={recipe.rating || 0} setRating={props.onSetRating} />
          </div>
          <EditableTag
            tags={recipe.tags}
            allTags={allRecipeTags.data.tags}
            editing={editing}
            onSetTags={props.onSetTags}
          />
          <Duration
            duration={recipe.duration}
            onSetDuration={props.onSetDuration}
          />
          <Servings
            servings={recipe.servings}
            portions={portions}
            onSetServings={(servings) => {
              setPortions(null);
              props.onSetServings(servings);
            }}
            onSetPortions={setPortions}
          />
          <Divider />
          <Ingredients
            ingredients={recipe.ingredients}
            scale={scale}
            onIngredient={props.onAddedIngredient}
            onRemove={props.onRemoveIngredient}
            onChangeQuantity={props.onChangeQuantity}
            onRename={props.onRenameIngredient}
          />
        </div>
        {editing || recipe.notes ? (
          <div className={"divider"}>
            <Notes value={recipe.notes ?? ""} onBlur={props.onSetNote} />
          </div>
        ) : null}
      </div>
      {(editing || recipe.steps.length > 0) && (
        <>
          <Divider />
          <RecipeSteps
            editing={editing}
            steps={recipe.steps}
            onSetSteps={props.onSetSteps}
          />
        </>
      )}
      <Divider />
      <ButtonGroup>
        {props.onCook && !editing && recipe.steps.length > 0 && (
          <Button
            label={"Cook"}
            dark
            onClick={() => props.onCook?.(portions)}
          />
        )}
        <Button
          label={editing ? "Save" : "Edit"}
          onClick={() => {
            if (editing && sourceProblem) {
              toast.error(sourceProblem);
              return;
            }
            props.onSave(editing);
          }}
        />
        {editing && (
          <Button
            label={"Cancel"}
            onClick={() => {
              setSourceProblem(null);
              props.onCancel();
            }}
          />
        )}
        {props.onAddToShoppinglist && (
          <AddToShoppinglist
            label={"Add to Shoppinglist"}
            onSelect={(shoppinglist) => {
              props.onAddToShoppinglist?.(
                shoppinglist.id,
                scale === 1
                  ? undefined
                  : recipe.ingredients.map((ri) => ({
                      ingredient_id: ri.ingredient.id,
                      ...scaleQuantity(ri.quantities[0], scale),
                    })),
              );
            }}
          />
        )}
        {props.onAddToMealPlan && (
          <AddToMealPlan
            label={"Add to Mealplan"}
            onSelect={(plan) => {
              props.onAddToMealPlan?.(plan);
            }}
          />
        )}
      </ButtonGroup>
    </div>
  );
}

function Name(props: { value: string; onBlur: (name: string) => void }) {
  const { editing } = useContext(RecipeContext);
  const [name, setName] = useState(props.value);
  if (editing) {
    return (
      <Input
        onBlur={() => {
          if (props.value !== name) {
            props.onBlur(name);
          }
        }}
        className={"w-full"}
        type={"text"}
        onChange={setName}
        value={name}
        placeholder={"New Name..."}
      />
    );
  }
  return (
    <h1 className={"capitalize underline underline-offset-2"}>{props.value}</h1>
  );
}

function Notes(props: { value: string; onBlur: (v: string) => void }) {
  const { editing } = useContext(RecipeContext);
  const [notes, setNotes] = useState(props.value);
  return (
    <div className={"flex flex-col gap-1ch h-full"}>
      <h2 className={"uppercase"}>Notes:</h2>
      {editing ? (
        <textarea
          className={classNames(editableFieldClass, "w-full flex-1 min-h-6lh")}
          placeholder={"Any notes?"}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          onBlur={() => {
            if (props.value !== notes) {
              props.onBlur(notes);
            }
          }}
        />
      ) : (
        <p className={"whitespace-pre-wrap"}>{props.value}</p>
      )}
    </div>
  );
}

function Ingredients(props: {
  ingredients: UnstoredRecipe["ingredients"];
  /** Multiplier for the displayed quantities (portions / servings). */
  scale: number;
  onIngredient: (i: IngredientInput, quantity: string) => void;
  onRemove: (name: IngredientInput["name"]) => void;
  onChangeQuantity: (name: IngredientInput["name"], quantity: string) => void;
  onRename?: (name: IngredientInput["name"], newName: string) => void;
}) {
  const { editing } = useContext(RecipeContext);
  const { onRename } = props;

  const sections = orderByAisles(props.ingredients);
  return (
    <div className={"flex flex-col gap-1ch"}>
      <p className="uppercase">Ingredients:</p>
      {props.ingredients.length > 0 && (
        <ul className={"space-y-1lh"}>
          {Object.entries(sections).map(([name, ingredients]) => {
            return (
              <ul key={name}>
                {ingredients.items.map((ingredient) => {
                  // As stored while editing, so an untouched quantity saves
                  // unchanged; scaled and easiest to read otherwise.
                  const quantity = editing
                    ? humanize(ingredient.quantities[0])
                    : displayQuantity(
                        scaleQuantity(ingredient.quantities[0], props.scale),
                      );
                  const name = ingredient.ingredient.name;
                  return (
                    <IngredientView
                      key={name}
                      ingredient={name}
                      quantity={quantity}
                      onRemove={() => props.onRemove(name)}
                      onChangeQuantity={(q) => props.onChangeQuantity(name, q)}
                      onRename={
                        onRename && ((newName) => onRename(name, newName))
                      }
                    />
                  );
                })}
              </ul>
            );
          })}
        </ul>
      )}
      {editing && (
        <SelectIngredientWithQuantity
          inputClassName={editableFieldClass}
          onIngredient={(ingredient, quantity) => {
            props.onIngredient(ingredient, humanize(quantity));
          }}
        />
      )}
    </div>
  );
}

function Duration(props: {
  duration: string | null;
  onSetDuration: (v: string) => void;
}) {
  const { editing } = useContext(RecipeContext);
  const [duration, setDuration] = useState(props.duration);
  if (editing) {
    return (
      <div className={"flex flex-row items-center gap-2ch"}>
        <p className={"flex-none"}>Duration:</p>
        <Input
          className={"flex-1 min-w-0"}
          onChange={setDuration}
          type={"text"}
          placeholder={"..."}
          value={duration || ""}
          onBlur={() => (duration ? props.onSetDuration(duration) : {})}
        />
      </div>
    );
  }
  if (props.duration) {
    return <p>Duration: {props.duration}</p>;
  }
  return null;
}

/**
 * How many portions the recipe makes. Editing sets the number as written;
 * viewing offers a slider that scales the ingredients to more or fewer
 * portions without changing the recipe.
 */
function Servings(props: {
  servings: number | null;
  portions: number | null;
  onSetServings: (servings: number | null) => void;
  onSetPortions: (portions: number | null) => void;
}) {
  const { editing } = useContext(RecipeContext);
  if (editing) {
    return (
      <div className={"flex flex-row gap-1ch"}>
        <p>Serves:</p>
        <Input
          type={"text"}
          placeholder={"portions"}
          value={props.servings ? String(props.servings) : ""}
          onChange={() => {}}
          onBlur={(value) => {
            const parsed = Number.parseInt(value);
            const servings = parsed > 0 ? parsed : null;
            if (servings !== props.servings) {
              props.onSetServings(servings);
            }
          }}
        />
      </div>
    );
  }
  if (!props.servings) {
    return null;
  }

  const portions = props.portions ?? props.servings;
  const max = Math.max(12, props.servings * 3);
  const scaled = portions !== props.servings;
  // Everything keeps its size while dragging: a label that grew, or a Reset
  // button or note that appeared, would move the slider under the finger.
  return (
    <div className={"flex flex-col gap-1ch"}>
      <div className={"flex flex-row items-center gap-1ch"}>
        <label
          htmlFor={"portions"}
          className={"whitespace-nowrap tabular-nums min-w-[22ch]"}
        >
          Serves {portions}
          {scaled && ` (recipe: ${props.servings})`}
        </label>
        <input
          id={"portions"}
          type={"range"}
          min={1}
          max={max}
          step={1}
          value={portions}
          aria-label={"Portions"}
          className={"accent-amber-500 flex-1 min-w-[10ch]"}
          onChange={(event) => {
            const value = Number(event.target.value);
            props.onSetPortions(value === props.servings ? null : value);
          }}
        />
        <Button
          label={"Reset"}
          type={"button"}
          disabled={!scaled}
          aria-hidden={!scaled}
          classNames={{ invisible: !scaled }}
          onClick={() => props.onSetPortions(null)}
        />
      </div>
      <p
        className={scaled ? "text-gray-600" : "invisible"}
        aria-hidden={!scaled}
      >
        Cook mode and Add to Shoppinglist use these amounts.
      </p>
    </div>
  );
}

export function Stars(props: {
  rating: number;
  setRating: (n: number) => void;
}) {
  function Star(props: { rating: number; idx: number; onClick: () => void }) {
    const css = props.idx <= props.rating ? "text-accent" : "text-faint";
    return (
      <span
        className={`cursor-pointer ${css}  hover:text-accent`}
        onClick={props.onClick}
      >
        *
      </span>
    );
  }

  return (
    <div>
      {[1, 2, 3, 4, 5].map((idx) => (
        <Star
          key={idx}
          rating={props.rating}
          idx={idx}
          onClick={() => {
            if (idx == props.rating) {
              // clicked the current one, set it back to 0
              props.setRating(0);
            } else {
              props.setRating(idx);
            }
          }}
        />
      ))}
    </div>
  );
}

type IngredientViewProps = {
  ingredient: IngredientInput["name"];
  quantity: string;
  onRemove: () => void;
  onChangeQuantity: (quantity: string) => void;
  onRename?: (newName: string) => void;
};

function IngredientView(props: IngredientViewProps) {
  const { editing } = useContext(RecipeContext);
  // While editing, an editable name takes the free room.
  return (
    <li
      className={classNames("flex flex-row items-center justify-between", {
        "gap-1ch": editing,
      })}
    >
      {editing && (
        <DeleteIcon className={"flex-none"} onClick={props.onRemove} />
      )}
      {editing && props.onRename ? (
        <Input
          type={"text"}
          value={props.ingredient}
          aria-label={"Ingredient name"}
          className={"min-w-0 flex-1 font-light text-muted"}
          onChange={() => {}}
          onBlur={props.onRename}
        />
      ) : (
        <p className="font-light text-muted whitespace-nowrap overflow-hidden overflow-ellipsis">
          {props.ingredient}
        </p>
      )}
      {!(editing && props.onRename) && <DottedLine />}
      {editing ? (
        <Input
          className={"w-12ch flex-none"}
          type={"text"}
          value={props.quantity}
          aria-label={"Quantity"}
          onChange={() => {}}
          onBlur={props.onChangeQuantity}
        />
      ) : (
        <p className="text-light" style={{ flex: "none" }}>
          {props.quantity}
        </p>
      )}
    </li>
  );
}

type BookSourceProps = {
  source: { page: number | null; title: string | null };
  onTitleChange: (title: string) => void;
  onPageChange: (page: number) => void;
  onBlur: () => void;
};

function BookSource(props: BookSourceProps) {
  return (
    <QueryBoundary what="book titles">
      <BookFields {...props} />
    </QueryBoundary>
  );
}

function BookFields(props: BookSourceProps) {
  const recipes = useRecipes();

  const names = recipes.data.recipes.flatMap((recipe) =>
    recipe.name ? [recipe.name] : [],
  );
  const uniqueNames = [...new Set(names)];

  return (
    <div className={"flex flex-row items-center gap-2ch"}>
      <Dropdown
        items={uniqueNames.map((name) => ({ name }))}
        onSelectedItem={({ name }) => props.onTitleChange(name)}
        onNewItem={(name) => props.onTitleChange(name)}
        placeholder={props.source.title || "Book title..."}
        onBlur={props.onBlur}
        dropdownClassnames={classNames(editableFieldClass, "flex-1 min-w-0")}
      />
      <p className={"flex-none"}>p.</p>
      <Input
        className={"w-8ch flex-none"}
        type={"number"}
        placeholder={"...page..."}
        value={props.source.page || 0}
        onChange={(value) => props.onPageChange(Number.parseInt(value))}
        onBlur={props.onBlur}
      />
    </div>
  );
}

// TODO: move this back into the normal show recipes
function ShowSource(props: {
  recipe: UnstoredRecipe;
  onBlur: (details: SourceDetails) => void;
  onIncomplete: (problem: string | null) => void;
}) {
  const recipe = props.recipe;
  const { editing } = useContext(RecipeContext);
  const [sourceChoice, setSourceChoice] = useState(recipe.source);

  const [source, setSource] = useState({
    url: recipe.source === "website" ? recipe.url : null,
    page: recipe.source === "book" ? recipe.page : null,
    title: recipe.source == "book" ? recipe.title : null,
    author: recipe.source === "manual" ? recipe.author : null,
  });

  type Choice = SourceDetails["source"];
  type Fields = typeof source;

  // Reports the source as soon as it's complete, whether that's from picking
  // a choice whose fields are already filled in or from finishing a field.
  // While a chosen book/website is incomplete, says what's missing instead,
  // so saving can't silently drop it.
  const report = (choice: Choice, { title, page, url, author }: Fields) => {
    const complete = (details: SourceDetails) => {
      props.onIncomplete(null);
      props.onBlur(details);
    };
    if (choice === "book") {
      if (title && page) {
        complete({ source: "book", title, page, url: null, author: null });
      } else {
        props.onIncomplete("A book source needs a title and a page.");
      }
    } else if (choice === "website") {
      if (url) {
        complete({
          source: "website",
          title: null,
          page: null,
          url,
          author: null,
        });
      } else {
        props.onIncomplete("A website source needs a URL.");
      }
    } else {
      // Crediting a person is optional, so a manual source is always complete.
      complete({
        source: "manual",
        title: null,
        page: null,
        url: null,
        author: author?.trim() || null,
      });
    }
  };

  const choose = (choice: Choice) => {
    setSourceChoice(choice);
    report(choice, source);
  };
  const bubbleUpToParent = () => report(sourceChoice, source);

  if (editing) {
    return (
      <div className={"flex flex-col gap-1ch"}>
        <div className={"flex flex-row gap-2ch"}>
          <Labeled label={"Book"} htmlFor={"book"}>
            <input
              type="radio"
              id="book"
              name="source"
              value="book"
              checked={sourceChoice === "book"}
              onChange={() => choose("book")}
            />
          </Labeled>
          <Labeled label={"Website"} htmlFor={"website"}>
            <input
              type="radio"
              id="website"
              name="source"
              value="website"
              checked={sourceChoice === "website"}
              onChange={() => choose("website")}
            />
          </Labeled>
          <Labeled label={"Manual"} htmlFor={"manual"}>
            <input
              type="radio"
              id="manual"
              name="source"
              value="manual"
              checked={sourceChoice === "manual"}
              onChange={() => choose("manual")}
            />
          </Labeled>
        </div>
        {sourceChoice === "manual" && (
          <Input
            className={"w-full"}
            type={"text"}
            placeholder={"Whose recipe? (optional)"}
            value={source.author || ""}
            onChange={(author) => setSource((prev) => ({ ...prev, author }))}
            onBlur={bubbleUpToParent}
          />
        )}
        {sourceChoice === "website" && (
          <Input
            className={"w-full"}
            type={"text"}
            placeholder={"The URL"}
            value={source.url || ""}
            onChange={(url) => setSource((prev) => ({ ...prev, url }))}
            onBlur={bubbleUpToParent}
          />
        )}
        {sourceChoice === "book" && (
          <BookSource
            source={source}
            onTitleChange={(title) => setSource((prev) => ({ ...prev, title }))}
            onPageChange={(page) => setSource((prev) => ({ ...prev, page }))}
            onBlur={bubbleUpToParent}
          />
        )}
      </div>
    );
  }
  switch (sourceChoice) {
    case "website": {
      const url = source.url || "";
      return (
        <a target="_blank" href={url} rel="noreferrer">
          {maybeHostname(url)}
        </a>
      );
    }
    case "book": {
      return (
        <div className="flex gap-2ch flex-row">
          <p className="mr-4ch">{source.title}</p>
          <p>{`p.${source.page}`}</p>
        </div>
      );
    }
    case "manual":
      return source.author ? <p>{`From ${source.author}`}</p> : null;
  }
}

function maybeHostname(v: string): string {
  try {
    return new URL(v).hostname;
  } catch (err) {
    return v;
  }
}

type InputProps = {
  placeholder?: string;
  onChange: (v: string) => void;
  className?: string;
  "aria-label"?: string;
} & (
  | { type: "text"; value: string; onBlur: (v: string) => void }
  | { type: "number"; value: number; onBlur: (v: number) => void }
);

function Input(props: InputProps) {
  const [value, setValue] = useState(props.value);
  return (
    <input
      onChange={(e) => {
        const v = e.target.value;
        setValue(v);
        props.onChange(v);
      }}
      onBlur={() =>
        props.type === "text"
          ? props.onBlur(value as string)
          : props.onBlur(value as number)
      }
      autoComplete={"off"}
      aria-label={props["aria-label"]}
      placeholder={props.placeholder}
      type={props.type}
      value={value}
      className={classNames(props.className, editableFieldClass)}
    />
  );
}
