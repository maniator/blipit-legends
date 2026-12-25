import { beforeEach, expect, it, vi } from "vitest";

const sendEvent = vi.hoisted(() => vi.fn());
vi.mock("@shared/utils/analytics", () => ({ sendEvent }));

let decisions: typeof import("./managerDecisions");

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.resetModules();
  sendEvent.mockClear();
  decisions = await import("./managerDecisions");
});

it("adds up what became of the questions, and starts again after each report", () => {
  for (const [question, how] of [
    ["a", "answered"],
    ["b", "passed"],
    ["c", "timed_out"],
    ["d", "answered"],
  ] as const) {
    decisions.decisionShown(question);
    decisions.decisionEnded(how);
  }
  decisions.reportDecisions();
  decisions.reportDecisions();
  decisions.decisionShown("e");
  decisions.reportDecisions();
  decisions.decisionEnded("passed");
  decisions.reportDecisions();
  expect(sendEvent.mock.calls).toEqual([
    ["manager_decisions", { shown: 4, answered: 2, passed: 1, timed_out: 1 }],
    ["manager_decisions", { shown: 1, answered: 0, passed: 0, timed_out: 0 }],
    ["manager_decisions", { shown: 0, answered: 0, passed: 1, timed_out: 0 }],
  ]);
});

it("counts a question once when it is drawn again or answered in two steps", () => {
  decisions.decisionShown("a");
  decisions.decisionShown("a");
  decisions.decisionEnded("answered");
  decisions.decisionEnded("answered");
  decisions.decisionShown("a");
  decisions.reportDecisions();
  expect(sendEvent.mock.calls[0][1]).toEqual({ shown: 1, answered: 1, passed: 0, timed_out: 0 });
});

it("counts a second question of the same kind at the same pitch", () => {
  decisions.decisionShown("steal");
  decisions.decisionEnded("passed");
  decisions.decisionGone();
  decisions.decisionShown("steal");
  decisions.decisionGone(); // Still open, so drawing it again is no new question.
  decisions.decisionShown("steal");
  decisions.reportDecisions();
  expect(sendEvent.mock.calls[0][1]).toMatchObject({ shown: 2, passed: 1 });
});

it("reports when the page is hidden or closed", () => {
  decisions.decisionShown("a");
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(sendEvent).toHaveBeenCalledTimes(1);
  decisions.decisionEnded("answered");
  window.dispatchEvent(new Event("pagehide"));
  expect(sendEvent).toHaveBeenCalledTimes(2);
});
