import { useState } from "react";
import { splitSteps } from "../../domain/steps.ts";
import { Button } from "../button.tsx";
import { ButtonGroup } from "../buttonGroup.tsx";
import { KebabMenu } from "../kebabMenu.tsx";
import { Popup } from "../popup.tsx";

/**
 * The recipe's method: a numbered list of steps. In edit mode each step is a
 * textarea with a menu to move or delete it, and steps can be added one at a
 * time or pasted in bulk. Every edit reports the whole new list.
 */
export function RecipeSteps(props: {
  editing: boolean;
  steps: string[];
  onSetSteps: (steps: string[]) => void;
}) {
  const { editing, steps, onSetSteps } = props;

  const replace = (index: number, text: string) =>
    onSetSteps(steps.map((step, i) => (i === index ? text : step)));
  const remove = (index: number) =>
    onSetSteps(steps.filter((_, i) => i !== index));
  const move = (from: number, to: number) => {
    const copy = [...steps];
    const [step] = copy.splice(from, 1);
    copy.splice(to, 0, step);
    onSetSteps(copy);
  };

  return (
    <section className={"flex flex-col gap-1ch"}>
      <h2 className="uppercase">Method:</h2>
      {steps.length > 0 && (
        <ol className={"space-y-1lh"}>
          {steps.map((step, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: steps have no id; position is their identity
            <li key={index} className={"flex flex-row gap-1ch items-start"}>
              <span className={"font-bold flex-none"}>{index + 1}.</span>
              {editing ? (
                <>
                  <textarea
                    // Uncontrolled draft, committed on blur. Keyed by its text so
                    // a move/delete re-seeds it with the step now in this slot.
                    key={step}
                    aria-label={`Step ${index + 1}`}
                    className={"w-full"}
                    rows={Math.max(2, Math.ceil(step.length / 60))}
                    defaultValue={step}
                    placeholder={"Describe this step..."}
                    autoFocus={step === "" && index === steps.length - 1}
                    onBlur={(event) => {
                      if (event.target.value !== step) {
                        replace(index, event.target.value);
                      }
                    }}
                  />
                  <StepMenu
                    isFirst={index === 0}
                    isLast={index === steps.length - 1}
                    onMoveUp={() => move(index, index - 1)}
                    onMoveDown={() => move(index, index + 1)}
                    onDelete={() => remove(index)}
                  />
                </>
              ) : (
                <p className={"whitespace-pre-line"}>{step}</p>
              )}
            </li>
          ))}
        </ol>
      )}
      {editing && (
        <PasteSteps
          onAddStep={() => onSetSteps([...steps, ""])}
          onPasted={(pasted) => onSetSteps([...steps, ...pasted])}
        />
      )}
    </section>
  );
}

function StepMenu(props: {
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}) {
  return (
    <KebabMenu>
      <div className={"flex flex-col gap-0.5lh"}>
        {!props.isFirst && (
          <Popup.CloseButton label={"Move up"} onClick={props.onMoveUp} />
        )}
        {!props.isLast && (
          <Popup.CloseButton label={"Move down"} onClick={props.onMoveDown} />
        )}
        <Popup.CloseButton
          label={"Delete"}
          className={"dark"}
          onClick={props.onDelete}
        />
      </div>
    </KebabMenu>
  );
}

function PasteSteps(props: {
  onAddStep: () => void;
  onPasted: (steps: string[]) => void;
}) {
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");

  if (!pasting) {
    return (
      <ButtonGroup>
        <Button
          label={"+ Add step"}
          type={"button"}
          onClick={props.onAddStep}
        />
        <Button
          label={"Paste steps"}
          type={"button"}
          onClick={() => setPasting(true)}
        />
      </ButtonGroup>
    );
  }

  const preview = splitSteps(text);
  const count = preview.length === 1 ? "1 step" : `${preview.length} steps`;
  const close = () => {
    setText("");
    setPasting(false);
  };

  return (
    <div className={"flex flex-col gap-1ch"}>
      <textarea
        aria-label={"Pasted steps"}
        className={"w-full"}
        rows={6}
        autoFocus
        placeholder={
          "Paste the method here: a numbered list, paragraphs, or one step per line."
        }
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {preview.length > 0 && (
        <>
          <p>{`This will add ${count}:`}</p>
          <ol className={"space-y-0.5lh text-gray-700"}>
            {preview.map((step, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: preview only, recomputed on every keystroke
              <li key={index} className={"flex flex-row gap-1ch"}>
                <span className={"flex-none"}>{index + 1}.</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
        </>
      )}
      <ButtonGroup>
        <Button
          label={`Add ${count}`}
          type={"button"}
          disabled={preview.length === 0}
          onClick={() => {
            props.onPasted(preview);
            close();
          }}
        />
        <Button label={"Cancel"} type={"button"} onClick={close} />
      </ButtonGroup>
    </div>
  );
}
