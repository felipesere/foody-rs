import { Button } from "./button.tsx";

export type ErrorPanelProps = {
  title?: string;
  error?: unknown;
  onRetry?: () => void;
};

export function ErrorPanel(props: ErrorPanelProps) {
  const { title = "Sorry, there is a problem", error, onRetry } = props;
  const detail = error instanceof Error ? error.message : undefined;

  return (
    <div
      role="alert"
      className="border-solid border-error border-2 px-2ch py-1lh space-y-1lh"
    >
      <p className="font-bold text-error">{title}</p>
      {detail && <p className="text-muted">{detail}</p>}
      {onRetry && <Button label="Try again" onClick={onRetry} />}
    </div>
  );
}
