import classnames from "classnames";

export function Progressbar({
  fraction,
  sticky,
}: {
  fraction: number;
  sticky?: boolean;
}) {
  return (
    <div
      className={classnames("px-2ch py-1lh bg-paper z-30", {
        "sticky top-0 ": sticky,
      })}
    >
      <div className="w-full bg-surface-muted rounded-full h-1.5">
        <div
          className="h-1.5 rounded-full bg-ink transition-all duration-100 ease-in-out"
          style={{ width: `${fraction}%` }}
        />
      </div>
    </div>
  );
}
