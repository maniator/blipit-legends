import type { Reporter } from "@shared/utils/analytics";

import { QUESTION_IS_ON } from "./switch";

/** There is nobody to ask outside the live site, or when the browser asks not to be tracked. */
export const reporterToAsk = (): Reporter | undefined =>
  QUESTION_IS_ON ? window.blipitReport : undefined;

let wanted = false;

export const startRecordingIfAllowed = (): void => {
  const reporter = reporterToAsk();
  wanted = reporter?.answer === "yes";
  if (!reporter || !wanted) return;
  void import("./recorder")
    .then(({ startRecorder }) => wanted && startRecorder(reporter))
    .catch(() => undefined); // Blocked or offline: the game goes on without.
};

export const answerQuestion = (answer: "yes" | "no"): void => {
  const reporter = reporterToAsk();
  if (!reporter || reporter.answer === answer) return;
  const wasRecording = reporter.answer === "yes";
  reporter.setAnswer(answer);
  startRecordingIfAllowed();
  if (wasRecording)
    void import("./recorder").then(({ stopRecorder }) => stopRecorder()).catch(() => undefined);
};
