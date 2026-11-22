import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { type ReactNode, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorPanel } from "./errorPanel.tsx";
import { Loading } from "./loading.tsx";

/**
 * Keeps a widget's loading and failure inside the widget. Anything below that
 * reads a suspense query shows `Loading` while it waits and an `ErrorPanel`
 * with a retry if the request fails, without taking the surrounding page down.
 * Page-level data needs none of this; the router's defaults already cover it.
 */
export function QueryBoundary(props: { what: string; children: ReactNode }) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          fallbackRender={({ error, resetErrorBoundary }) => (
            <ErrorPanel
              title={`Could not load the ${props.what}`}
              error={error}
              onRetry={resetErrorBoundary}
            />
          )}
        >
          <Suspense fallback={<Loading what={props.what} />}>
            {props.children}
          </Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
