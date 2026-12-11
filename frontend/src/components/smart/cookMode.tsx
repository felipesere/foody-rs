import classnames from "classnames";
import { useEffect, useRef, useState } from "react";
import type { Recipe } from "../../api/v1/recipes.ts";
import { useCookProgress } from "../../hooks/useCookProgress.ts";
import {
  displayQuantity,
  portionScale,
  scaleQuantity,
} from "../../quantities.ts";
import { Button } from "../button.tsx";
import { ButtonGroup } from "../buttonGroup.tsx";
import { Progressbar } from "../progressbar.tsx";

/**
 * Cooking view: every step in large text, tap to tick it off; the first step
 * not yet done is highlighted and kept in view. Ingredients sit alongside on
 * wide screens and behind a toggle on phones.
 */
export function CookMode(props: {
  recipe: Recipe;
  /** Portions picked on the recipe page, to scale the ingredients to. */
  portions?: number;
  onBack: () => void;
}) {
  const { recipe } = props;
  const scale = portionScale(recipe.servings, props.portions);
  const progress = useCookProgress(recipe.id, recipe.steps);
  const [showIngredients, setShowIngredients] = useState(false);

  const steps = recipe.steps;
  const done = new Set(progress.doneSteps);
  const got = new Set(progress.gotIngredients);
  const current = steps.findIndex((_, i) => !done.has(i));
  const doneCount = done.size;

  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (current >= 0) {
      currentRef.current?.scrollIntoView?.({
        block: "center",
        behavior: "smooth",
      });
    }
  }, [current]);

  return (
    <div className="content-grid space-y-1lh pb-10lh">
      <header className="flex flex-row flex-wrap justify-between items-center gap-2ch">
        <h1 className="capitalize underline underline-offset-2">
          {recipe.name}
        </h1>
        <ButtonGroup>
          <Button
            label={"Back to recipe"}
            type={"button"}
            onClick={props.onBack}
          />
          <Button label={"Reset"} type={"button"} onClick={progress.reset} />
        </ButtonGroup>
      </header>

      <div>
        <Progressbar
          sticky
          fraction={steps.length ? (100 * doneCount) / steps.length : 0}
        />
        <p>
          {doneCount} of {steps.length} steps done
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2ch sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <aside className="flex flex-col gap-1ch">
          <Button
            label={showIngredients ? "Hide ingredients" : "Show ingredients"}
            type={"button"}
            className={"sm:hidden"}
            onClick={() => setShowIngredients((show) => !show)}
          />
          <section
            className={classnames("sm:block", { hidden: !showIngredients })}
          >
            <h2 className="uppercase">
              Ingredients{scale !== 1 && ` (for ${props.portions})`}:
            </h2>
            <ul>
              {recipe.ingredients.map(({ ingredient, quantities }) => {
                const isGot = got.has(ingredient.id);
                return (
                  <li key={ingredient.id}>
                    <button
                      type="button"
                      aria-pressed={isGot}
                      className={classnames(
                        "borderless bg-transparent w-full text-left flex flex-row gap-1ch",
                        // The global button styles fix the text colour, so
                        // dim with opacity instead.
                        { "opacity-50 line-through": isGot },
                      )}
                      onClick={() => progress.toggleIngredient(ingredient.id)}
                    >
                      <span aria-hidden>{isGot ? "☑" : "☐"}</span>
                      <span className="flex-1">{ingredient.name}</span>
                      <span className="flex-none">
                        {displayQuantity(scaleQuantity(quantities[0], scale))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>

        <section className="flex flex-col gap-1ch">
          <h2 className="uppercase">Method:</h2>
          {steps.length === 0 ? (
            <p>This recipe has no steps yet.</p>
          ) : (
            <ol className="flex flex-col gap-1lh">
              {steps.map((step, index) => {
                const isDone = done.has(index);
                const isCurrent = index === current;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: steps have no id; position is their identity
                  <li key={index}>
                    <button
                      ref={isCurrent ? currentRef : undefined}
                      type="button"
                      aria-pressed={isDone}
                      aria-current={isCurrent ? "step" : undefined}
                      className={classnames(
                        "w-full text-left flex flex-row gap-1ch px-1ch py-0.5lh text-xl",
                        {
                          "bg-amber-100 shadow font-bold": isCurrent,
                          "bg-white": !isCurrent,
                          "opacity-50": isDone,
                        },
                      )}
                      onClick={() => progress.toggleStep(index)}
                    >
                      <span aria-hidden className="flex-none">
                        {isDone ? "☑" : "☐"}
                      </span>
                      <span className="flex-none">{index + 1}.</span>
                      <span className="whitespace-pre-line">{step}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {steps.length > 0 && current === -1 && (
            <p className="text-xl">All steps done. Enjoy!</p>
          )}
        </section>
      </div>
    </div>
  );
}
