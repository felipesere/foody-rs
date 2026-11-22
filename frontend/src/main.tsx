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
          toastOptions={{
            classNames: {
              toast: "bg-paper border-solid border-ink border-2 px-2ch py-2lh",
              closeButton: "bg-paper",
            },
          }}
          position={"top-right"}
          closeButton
        />
      </QueryClientProvider>
    </StrictMode>,
  );
}
