import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import {
  type ErrorComponentProps,
  Link,
  useRouter,
} from "@tanstack/react-router";
import { ErrorPanel } from "./components/errorPanel.tsx";
import { Loading } from "./components/loading.tsx";

/** Router-wide defaults: any route without its own pending, error or
 * not-found component falls back to these. */

export function RoutePending() {
  return (
    <div className="content-grid">
      <Loading />
    </div>
  );
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const queryErrors = useQueryErrorResetBoundary();

  return (
    <div className="content-grid">
      <ErrorPanel
        error={error}
        onRetry={() => {
          // Forget failed queries first, or a suspense query keeps rethrowing
          // its cached error; then rerun the loaders and the boundary.
          queryErrors.reset();
          reset();
          void router.invalidate();
        }}
      />
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="content-grid space-y-1lh">
      <p className="font-bold">Page not found</p>
      <p>
        Check the address, or go back to the <Link to="/">shopping lists</Link>.
      </p>
    </div>
  );
}
