import classnames from "classnames";
import { Button, type ButtonProps } from "./button.tsx";

/*
  Destructive actions all look the same across the app: a `dark` button
  labelled "Delete". Pass `label` only when the surrounding screen has its
  own wording convention (e.g. the voice-driven fullscreen list).
*/
export function DeleteButton(
  props: Omit<ButtonProps, "label" | "dark"> & {
    label?: string;
  },
) {
  const { label, ...restProps } = props;
  return <Button {...restProps} dark label={label ?? "Delete"} />;
}

/*
  The inline variant, for removing one row out of a list while editing.
  There is no room for a label, so it is a bare ⓧ that reddens on hover.
*/
export function DeleteIcon(props: {
  className?: string;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type={"button"}
      aria-label={props.label ?? "Delete"}
      className={classnames(
        props.className,
        "borderless bg-transparent hover:text-red-700",
      )}
      onClick={props.onClick}
    >
      ⓧ
    </button>
  );
}
