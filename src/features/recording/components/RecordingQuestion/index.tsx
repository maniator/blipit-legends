import * as React from "react";

import { SHOWN_IN_RECORDINGS } from "@feat/recording/masking";
import { answerQuestion, reporterToAsk } from "@feat/recording/recording";

import { Answer, Answers, ChangeButton, Question, Words } from "./styles";

/**
 * Asks once whether we may remember the device and record, and afterwards offers to change the
 * answer. Nothing is kept or recorded before a yes.
 */
const RecordingQuestion: React.FunctionComponent = () => {
  const reporter = reporterToAsk();
  const [answer, setAnswer] = React.useState(reporter?.answer);
  const [asking, setAsking] = React.useState(answer === undefined);
  if (!reporter) return null;

  const choose = (chosen: "yes" | "no") => {
    answerQuestion(chosen);
    setAnswer(chosen);
    setAsking(false);
  };

  if (!asking)
    return (
      <ChangeButton onClick={() => setAsking(true)} {...SHOWN_IN_RECORDINGS}>
        Screen recording is {answer === "yes" ? "on" : "off"}. Change
      </ChangeButton>
    );
  return (
    <Question
      role="region"
      aria-labelledby="recording-question"
      data-testid="recording-question"
      {...SHOWN_IN_RECORDINGS}
    >
      <Words>
        <h2 id="recording-question">May we record how you use BlipIt?</h2>
        <p>
          It helps us find what goes wrong. If you say OK, we remember this device with an ID saved
          on it and record your screen in BlipIt. Names, what you type and the 3D picture stay
          hidden. You can change this here at any time.{" "}
          <a href="/help/saves/#privacy">What we collect</a>
        </p>
        <p>Under 16? Please choose No thanks.</p>
      </Words>
      <Answers>
        <Answer onClick={() => choose("no")}>No thanks</Answer>
        <Answer onClick={() => choose("yes")}>OK</Answer>
      </Answers>
    </Question>
  );
};

export default RecordingQuestion;
