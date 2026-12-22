import * as React from "react";

import type { HighlightText } from "@feat/broadcast/highlights/describe";

import Icon from "../Icon";
import type { HighlightControls } from "../props";
import { IconButton, QuietButton } from "../shared.styles";
import { Bar, Count, Situation, Strip, Words } from "./styles";

export const HighlightsBar: React.FunctionComponent<{ highlights: HighlightControls }> = ({
  highlights,
}) => {
  const { index, count } = highlights.clip;
  // The button that opened this went away with the final card, so focus moves here.
  const nextRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => nextRef.current?.focus({ preventScroll: true }), []);
  return (
    <Bar role="group" aria-label="Highlights controls" data-testid="highlights-bar">
      <IconButton
        type="button"
        onClick={highlights.onPrevious}
        aria-label={index === 0 ? "Start this highlight again" : "Previous highlight"}
        title="Previous"
      >
        <Icon name="previous" />
      </IconButton>
      <Count>
        Highlight {index + 1}/{count}
      </Count>
      <IconButton
        ref={nextRef}
        type="button"
        onClick={highlights.onNext}
        aria-label={index + 1 === count ? "Finish highlights" : "Next highlight"}
        title="Next"
      >
        <Icon name="skip" />
      </IconButton>
      <QuietButton type="button" onClick={highlights.onExit}>
        Done
      </QuietButton>
    </Bar>
  );
};

/** What is being shown, and the score when it happened. */
export const HighlightCaption: React.FunctionComponent<{
  text: HighlightText;
  /** "HBK 2, MSA 3" */
  score: string;
}> = ({ text, score }) => (
  <Strip role="status" data-testid="highlight-caption">
    <Words>
      <Situation>
        {text.inning}, {score}
      </Situation>
      <strong>{text.title}</strong>
      {text.detail}
    </Words>
  </Strip>
);
