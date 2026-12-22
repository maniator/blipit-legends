import * as React from "react";

import { SHOWN_IN_RECORDINGS } from "@feat/recording/masking";
import { answerQuestion, canAsk, currentAnswer, onAnswer } from "@feat/recording/recording";

import { Answer, Answers, ChangeButton, Question, Words } from "./styles";

/**
 * Asks once whether we may remember the device and record, and afterwards offers to change the
 * answer. Nothing is kept or recorded before a yes.
 */
const RecordingQuestion: React.FunctionComponent = () => {
  const answer = React.useSyncExternalStore(onAnswer, currentAnswer);
  const [changing, setChanging] = React.useState(false);
  const [height, setHeight] = React.useState(0);
  const title = React.useRef<HTMLHeadingElement>(null);
  const change = React.useRef<HTMLButtonElement>(null);
  const touched = React.useRef(false);
  const asking = changing || answer === undefined;

  // The button that was pressed is gone, so whoever uses a keyboard goes on from what replaced it.
  React.useEffect(() => {
    if (touched.current) (asking ? title : change).current?.focus();
  }, [asking]);

  // The question lies over the page. Room below the menu lets all of it scroll into view.
  const measure = React.useCallback((question: HTMLElement | null) => {
    if (!question) return;
    const observer = new ResizeObserver(() => setHeight(question.offsetHeight));
    observer.observe(question);
    return () => observer.disconnect();
  }, []);

  if (!canAsk()) return null;

  const choose = (chosen: "yes" | "no") => {
    touched.current = true;
    answerQuestion(chosen);
    setChanging(false);
  };
  const askAgain = () => {
    touched.current = true;
    setChanging(true);
  };

  if (!asking)
    return (
      <ChangeButton ref={change} onClick={askAgain} {...SHOWN_IN_RECORDINGS}>
        Screen recording is {answer === "yes" ? "on" : "off"}. Change
      </ChangeButton>
    );
  return (
    <>
      <div style={{ height }} />
      <Question
        ref={measure}
        role="region"
        aria-labelledby="recording-question"
        data-testid="recording-question"
        {...SHOWN_IN_RECORDINGS}
      >
        <Words>
          <h2 id="recording-question" ref={title} tabIndex={-1}>
            May we record how you use BlipIt?
          </h2>
          <p>
            It helps us find what goes wrong. If you say OK, we remember this device with an ID
            saved on it and record your screen in BlipIt. Names, what you type and the 3D picture
            stay hidden. You can change this here at any time.{" "}
            <a href="/help/saves/#privacy">What we collect</a>
          </p>
          <p>Under 16? Please choose No thanks.</p>
        </Words>
        <Answers>
          <Answer onClick={() => choose("no")}>No thanks</Answer>
          <Answer onClick={() => choose("yes")}>OK</Answer>
        </Answers>
      </Question>
    </>
  );
};

export default RecordingQuestion;
