import { createFileRoute, redirect } from "@tanstack/react-router";
import { HTTPError } from "ky";
import { meQueryOptions } from "../api/v1/session.ts";

export const Route = createFileRoute("/_auth")({
  // Gate every authenticated route on a live Rails session: fetch /api/v1/me
  // (cached in the query client). A 401 means no session, so bounce to login;
  // any other failure is a real error and goes to the router's error screen.
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData(meQueryOptions());
    } catch (error) {
      if (!(error instanceof HTTPError && error.response.status === 401)) {
        throw error;
      }
      throw redirect({
        to: "/login",
        search: {
          redirect: location.href,
        },
      });
    }
  },
});
