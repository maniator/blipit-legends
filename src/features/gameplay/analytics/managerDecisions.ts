import { sendEvent } from "@shared/utils/analytics";

type Ending = "answered" | "passed" | "timed_out";

const NONE = { shown: 0, answered: 0, passed: 0, timed_out: 0 };
/** What happened to the questions since the last report. */
let counts = { ...NONE };
/** The question on screen. A question can be drawn again, or answered in two steps. */
let current: string | undefined;
let isOpen = false;
let listening = false;

/** Reports the questions since the last report, and nothing if there were none. */
export const reportDecisions = (): void => {
  if (Object.values(counts).every((count) => count === 0)) return;
  sendEvent("manager_decisions", counts);
  counts = { ...NONE };
};

/** @param question What tells this question from the ones before it. It is never sent. */
export const decisionShown = (question: string): void => {
  if (question === current) return;
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => document.hidden && reportDecisions());
    window.addEventListener("pagehide", reportDecisions);
  }
  current = question;
  isOpen = true;
  counts.shown += 1;
};

/** No question is on screen, so the next one is new even at the same pitch. */
export const decisionGone = (): void => {
  if (!isOpen) current = undefined;
};

export const decisionEnded = (how: Ending): void => {
  if (!isOpen) return;
  isOpen = false;
  counts[how] += 1;
};
