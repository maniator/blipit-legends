import type { Reporter } from "@shared/utils/analytics";

import { QUESTION_IS_ON } from "./switch";

type Answer = "yes" | "no";

/** There is nobody to ask outside the live site, or when the browser asks not to be tracked. */
const reporterToAsk = (): Reporter | undefined => {
  const reporter = window.blipitReport;
  const isLive = !reporter?.environment || reporter.environment === "production";
  return QUESTION_IS_ON && isLive ? reporter : undefined;
};

let wanted = false;
let recorderAsked = false;
const listeners = new Set<() => void>();

/** Starts or stops recording, whichever the answer now calls for. */
const follow = (): void => {
  const reporter = reporterToAsk();
  wanted = reporter?.answer === "yes";
  if (reporter && (wanted || recorderAsked)) {
    recorderAsked = true;
    void import("./recorder")
      .then(({ startRecorder, stopRecorder }) =>
        wanted ? startRecorder(reporter) : stopRecorder(),
      )
      .catch(() => undefined); // Blocked or offline: the game goes on without.
  }
  for (const listener of listeners) listener();
};

export const canAsk = (): boolean => reporterToAsk() !== undefined;
export const currentAnswer = (): Answer | undefined => reporterToAsk()?.answer;

export const onAnswer = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const answerQuestion = (answer: Answer): void => {
  if (currentAnswer() === answer) return;
  reporterToAsk()?.setAnswer(answer);
  follow();
};

/** Records a player who said yes before, and follows an answer given in another tab. */
export const startRecordingIfAllowed = (): void => {
  const lookAgain = () => {
    const visitor = reporterToAsk()?.visitor;
    const before = currentAnswer();
    reporterToAsk()?.readAnswer();
    if (currentAnswer() !== before || reporterToAsk()?.visitor !== visitor) follow();
  };
  window.addEventListener("storage", lookAgain);
  // A page that comes back as it was left has missed those messages.
  window.addEventListener("pageshow", (event) => event.persisted && lookAgain());
  follow();
};
