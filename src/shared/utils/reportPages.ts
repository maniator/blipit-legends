import type { createBrowserRouter } from "react-router";

import { sendPageView } from "./analytics";

type Router = Pick<ReturnType<typeof createBrowserRouter>, "state" | "subscribe">;

/** These only send people on to the page they are really after, which reports itself. */
const ONLY_FORWARDS = ["/*", "/help/*", "/career-stats"];

/** Reports every page that opens by its route, `/teams/:teamId/edit`, so no id leaves the device. */
export const reportPages = (router: Router): void => {
  let shown = "";
  const report = ({ initialized, navigation, location, matches }: Router["state"]): void => {
    if (!initialized || navigation.state !== "idle" || location.pathname === shown) return;
    shown = location.pathname;
    const page = `/${matches.flatMap(({ route }) => route.path ?? []).join("/")}`;
    if (!ONLY_FORWARDS.includes(page)) sendPageView(page);
  };
  report(router.state);
  router.subscribe(report);
};
