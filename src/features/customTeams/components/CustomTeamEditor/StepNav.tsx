import * as React from "react";

import Icon from "@shared/components/Icon";

import type { EditorPart } from "./useEditorPlace";
import { STEPS } from "./useEditorPlace";
import { RowProblem, SrOnly, StepButton, StepList } from "./workspaceStyles";

const NAMES: Record<EditorPart, string> = { name: "Name", look: "Look", players: "Players" };

type Props = {
  step: EditorPart;
  /** A saved team has the same parts, but in no order. */
  isGuide: boolean;
  /** The steps that still miss something, once the user went past them. */
  unfinished: ReadonlySet<EditorPart>;
  onOpen: (step: EditorPart) => void;
};

/** The parts of a team, any of which can be opened at any time. */
export const StepNav: React.FunctionComponent<Props> = ({ step, isGuide, unfinished, onOpen }) => (
  <nav aria-label={isGuide ? "Steps" : "Parts of the team"}>
    <StepList>
      {STEPS.map((one, i) => (
        <li key={one}>
          <StepButton
            type="button"
            $done={isGuide && i < STEPS.indexOf(step)}
            aria-current={one === step ? (isGuide ? "step" : "page") : undefined}
            onClick={() => onOpen(one)}
            data-testid={`team-step-${one}`}
          >
            {isGuide && `${i + 1}. `}
            {NAMES[one]}
            {one !== step && unfinished.has(one) && (
              <RowProblem>
                {" "}
                <Icon name="warning" />
                <SrOnly>, something is missing</SrOnly>
              </RowProblem>
            )}
          </StepButton>
        </li>
      ))}
    </StepList>
  </nav>
);
