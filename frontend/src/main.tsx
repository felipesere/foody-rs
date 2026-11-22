import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { HTTPError } from "ky";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { Toaster, toast } from "sonner";
import { apiErrorMessage } from "./api/v1/index.ts";
import "./index.css";
import { RouteError, RouteNotFound, RoutePending } from "./routeStates.tsx";
import { routeTree } from "./routeTree.gen";

const queryClient = new QueryClient({
  // One place that tells the user a write failed, so no mutation can fail
  // silently. Hooks keep their own onError for rollbacks; this adds the toast.
  mutationCache: new MutationCache({
    onError: (error) => {
      toast.error(apiErrorMessage(error));
    },
  }),
  defaultOptions: {
    queries: {
      // A request the server rejected will be rejected again; only retry once
      // when the server or the network might just have hiccuped, so a real
      // failure reaches the error panel in about a second.
      retry: (failures, error) =>
        failures < 1 &&
        !(error instanceof HTTPError && error.response.status < 500),
      gcTime: 1000 * 60 * 60 * 24 * 7, // 1week
    },
  },
});

const localStoragePersister = createSyncStoragePersister({
  storage: window.localStorage,
});

persistQueryClient({
  queryClient,
  persister: localStoragePersister,
  dehydrateOptions: {
    shouldDehydrateQuery: (query): boolean => {
      return query.meta?.persist || false;
    },
  },
});

const router = createRouter({
  context: {
    queryClient,
  },
  routeTree,
  defaultPendingComponent: RoutePending,
  defaultPendingMs: 300,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
});

function ToastIcon(props: { glyph: string }) {
  return (
    <span
      aria-hidden
      className="inline-block min-w-2ch text-center border-solid border-current border-2 leading-none"
    >
      {props.glyph}
    </span>
  );
}

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

interface Meta extends Record<string, unknown> {
  persist?: boolean;
}

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: Meta;
  }
}

const rootElement = document.getElementById("root");
if (rootElement && !rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <ReactQueryDevtools initialIsOpen={false} />
        <Toaster
          position={"top-right"}
          closeButton
          icons={{
            success: <ToastIcon glyph={"\u2713"} />,
            info: <ToastIcon glyph={"i"} />,
            warning: <ToastIcon glyph={"!"} />,
            error: <ToastIcon glyph={"!"} />,
          }}
          toastOptions={{
            // Sonner's own stylesheet outranks utility classes, so switch it
            // off and style the toast like every other box in the app.
            unstyled: true,
            classNames: {
              toast:
                "relative flex w-full items-start gap-1ch bg-paper text-ink font-mono border-solid border-ink border-2 px-1ch py-0.5lh shadow",
              error: "border-error! text-error!",
              icon: "shrink-0",
              content: "min-w-0",
              closeButton:
                "order-last ml-auto shrink-0 px-1ch min-h-1lh text-ink bg-control shadow cursor-pointer",
            },
          }}
        />
      </QueryClientProvider>
    </StrictMode>,
  );
}
