import "posthog-js/dist/posthog-recorder";

import { openRoute, type Reporter } from "@shared/utils/analytics";
import { SessionReplayExtensions } from "posthog-js/dist/extension-bundles";
import posthog from "posthog-js/dist/module.slim.no-external";

import { maskAttribute, maskText } from "./masking";

const page = (): string => `${window.location.origin}${openRoute()}`;

/**
 * Records the screen with PostHog, for a player who said yes. It only records: events keep going
 * through `public/visits.js`, under the same ids, and nothing is kept on the device here.
 */
export const startRecorder = (reporter: Reporter): void => {
  const ids = { distinctID: reporter.visitor, sessionID: reporter.visit };
  if (posthog.__loaded) {
    if (posthog.get_distinct_id() !== reporter.visitor)
      posthog.reset({ resetDeviceID: true, bootstrap: ids });
    posthog.startSessionRecording();
    return;
  }
  posthog.init(reporter.project.token, {
    __extensionClasses: SessionReplayExtensions,
    api_host: reporter.project.server,
    ui_host: "https://us.posthog.com",
    bootstrap: ids,
    persistence: "memory",
    person_profiles: "never",
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_performance: false,
    disable_external_dependency_loading: true,
    // The project says whether to record at all, so its settings are fetched, but no feature flags.
    advanced_disable_feature_flags: true,
    advanced_disable_feature_flags_on_first_load: true,
    enable_recording_console_log: false,
    before_send: (event) => {
      if (event?.event !== "$snapshot") return null;
      event.properties.$current_url = page();
      return event;
    },
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "*",
      maskTextFn: maskText,
      maskAttributeFn: maskAttribute,
      maskCapturedNetworkRequestFn: (request) => ({ ...request, name: page() }),
      captureCanvas: { recordCanvas: false },
      recordHeaders: false,
      recordBody: false,
    },
  });
  posthog.onSessionId((visit) => reporter.follow(visit));
};

export const stopRecorder = (): void => {
  if (!posthog.__loaded) return;
  posthog.stopSessionRecording();
  // Sends what was still waiting under the old ids, and forgets them.
  posthog.reset(true);
};
