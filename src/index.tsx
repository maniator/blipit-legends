import "@fontsource-variable/inter";
import "./index.scss";

import * as React from "react";
import { createRoot } from "react-dom/client";

import { followEngineLink } from "@feat/gameplay/engineAdapter/switch";
import { startRecordingIfAllowed } from "@feat/recording/recording";
import { theme } from "@shared/theme";
import { reportErrors } from "@shared/utils/reportErrors";
import { reportPages } from "@shared/utils/reportPages";
import { initSeed } from "@shared/utils/rng";
import { Analytics } from "@vercel/analytics/react";
import { RouterProvider } from "react-router";
import { ThemeProvider } from "styled-components";

import { router } from "./router";

followEngineLink();
initSeed();
reportErrors();
reportPages(router);
startRecordingIfAllowed();

/** Whoever saved 3D for offline gets its newer files too, once the page has settled. */
const UPDATE_DELAY_MS = 15_000;
window.setTimeout(() => {
  void import("@feat/broadcast/offline/offlineCopy")
    .then(({ refreshOffline }) => refreshOffline())
    .catch(() => undefined);
}, UPDATE_DELAY_MS);

createRoot(document.getElementById("game")!).render(
  <ThemeProvider theme={theme}>
    <RouterProvider router={router} />
    {__IS_VERCEL_BUILD__ && <Analytics />}
  </ThemeProvider>,
);
