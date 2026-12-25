import type { Reporter } from "@shared/utils/analytics";
import { sendPageView } from "@shared/utils/analytics";
import posthog from "posthog-js/dist/module.slim.no-external";
import { beforeEach, expect, it, vi } from "vitest";

import { startRecorder, stopRecorder } from "./recorder";

vi.mock("posthog-js/dist/posthog-recorder", () => ({}));
vi.mock("posthog-js/dist/extension-bundles", () => ({ SessionReplayExtensions: {} }));
vi.mock("posthog-js/dist/module.slim.no-external", () => ({
  default: {
    __loaded: false,
    get_distinct_id: vi.fn(),
    reset: vi.fn(),
    init: vi.fn(),
    onSessionId: vi.fn(),
    startSessionRecording: vi.fn(),
    stopSessionRecording: vi.fn(),
  },
}));

const reporter = {
  visit: "visit",
  visitor: "visitor",
  follow: vi.fn(),
  project: { token: "phc_test", server: "https://e.example" },
} as unknown as Reporter;

beforeEach(() => {
  vi.clearAllMocks();
  posthog.__loaded = false;
});

const settings = () => {
  startRecorder(reporter);
  return vi.mocked(posthog.init).mock.calls[0][1]!;
};

it("records under the same ids as the reports, and keeps nothing on the device", () => {
  expect(settings()).toMatchObject({
    api_host: "https://e.example",
    bootstrap: { distinctID: "visitor", sessionID: "visit" },
    persistence: "memory",
    autocapture: false,
    session_recording: { maskAllInputs: true, maskTextSelector: "*" },
  });
  vi.mocked(posthog.onSessionId).mock.calls[0][0]("next", null);
  expect(reporter.follow).toHaveBeenCalledWith("next");
});

it("sends only recordings, with the route instead of the address", () => {
  sendPageView("/teams/:teamId/edit");
  const send = settings().before_send as (event: object | null) => object | null;
  expect(send({ event: "$pageview", properties: {} })).toBeNull();
  expect(send(null)).toBeNull();
  const shot = { event: "$snapshot", properties: { $current_url: "https://blipit.net/teams/1" } };
  expect(send(shot)).toMatchObject({
    properties: { $current_url: `${window.location.origin}/teams/:teamId/edit` },
  });
  const request = settings().session_recording!.maskCapturedNetworkRequestFn!;
  expect(request({ name: "https://blipit.net/teams/1" } as never)!.name).not.toContain("/1");
});

it("stops, and picks up again under the new ids after a no and another yes", () => {
  stopRecorder();
  expect(posthog.stopSessionRecording).not.toHaveBeenCalled(); // Never started.
  posthog.__loaded = true;
  stopRecorder();
  expect(posthog.stopSessionRecording).toHaveBeenCalled();
  expect(posthog.reset).toHaveBeenCalledWith(true);
  vi.mocked(posthog.get_distinct_id).mockReturnValue("before");
  startRecorder(reporter);
  expect(posthog.reset).toHaveBeenCalledWith({
    resetDeviceID: true,
    bootstrap: { distinctID: "visitor", sessionID: "visit" },
  });
  expect(posthog.startSessionRecording).toHaveBeenCalled();
  expect(posthog.init).not.toHaveBeenCalled();
});
