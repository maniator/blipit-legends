import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "./watchErrors";
import "@fontsource-variable/inter";
import "./index.scss";

import * as React from "react";
import { createRoot } from "react-dom/client";

import { countFinishedGames } from "@feat/careerStats/utils/countFinishedGames";
import { followPitchNoteLink } from "@feat/gameplay/engineAdapter/pitchNoteLink";
import { moveOldGames } from "@feat/gameplay/utils/moveOldGames";
import { startRecordingIfAllowed } from "@feat/recording/recording";
import { reportFull } from "@feat/space/reportFull";
import StudioIntro from "@shared/components/StudioIntro";
import { theme } from "@shared/theme";
import { appLog } from "@shared/utils/logger";
import { titlePages } from "@shared/utils/pageTitles";
import { reportPages } from "@shared/utils/reportPages";
import { initSeed } from "@shared/utils/rng";
import { Analytics } from "@vercel/analytics/react";
import { RouterProvider } from "react-router";
import { ThemeProvider } from "styled-components";

import { getDb } from "@storage/db";

import { router } from "./router";

followPitchNoteLink();
initSeed();
titlePages(router);
reportPages(router);
reportFull();
startRecordingIfAllowed();

/** Whoever saved 3D for offline gets its newer files too, once the page has settled. */
const UPDATE_DELAY_MS = 15_000;
window.setTimeout(() => {
  void import("@blipit/broadcast/offline/offlineCopy")
    .then(({ refreshOffline }) => refreshOffline())
    .catch(() => undefined);
}, UPDATE_DELAY_MS);

/**
 * Unfinished games of the old engine go on on the new one, and games that were over when the app
 * closed get into the career stats.
 */
const MOVE_GAMES_DELAY_MS = 3_000;
window.setTimeout(() => {
  void moveOldGames().catch((err: unknown) => appLog.error("Could not move old games:", err));
  void getDb()
    .then(countFinishedGames)
    .catch((err: unknown) => appLog.error("Could not count finished games:", err));
}, MOVE_GAMES_DELAY_MS);

createRoot(document.getElementById("game")!).render(
  <ThemeProvider theme={theme}>
    <StudioIntro />
    <RouterProvider router={router} />
    {__IS_VERCEL_BUILD__ && <Analytics beforeSend={window.webAnalyticsBeforeSend} />}
  </ThemeProvider>,
);
