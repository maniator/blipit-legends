import type { createBrowserRouter } from "react-router";

import { sendPageView } from "./analytics";

type Router = Pick<ReturnType<typeof createBrowserRouter>, "state" | "subscribe">;

/** Reports every page that opens by its route, `/teams/:teamId/edit`, so no id leaves the device. */
export const reportPages = (router: Router): void => {
  let shown = "";
  const report = ({ initialized, navigation, location, matches }: Router["state"]): void => {
    if (!initialized || navigation.state !== "idle" || location.pathname === shown) return;
    shown = location.pathname;
    const parts = matches.flatMap(({ route }) => route.path ?? []);
    sendPageView(`/${parts.join("/")}`);
  };
  report(router.state);
  router.subscribe(report);
};
