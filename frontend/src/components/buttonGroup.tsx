import type { PropsWithChildren } from "react";

type ButtonGroupProps = PropsWithChildren;
export function ButtonGroup(props: ButtonGroupProps) {
  return (
    <div
      className={
        "flex flex-wrap gap-x-2ch gap-y-1ch justify-start items-center"
      }
    >
      {props.children}
    </div>
  );
}
