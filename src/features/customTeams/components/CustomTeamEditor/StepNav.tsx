import * as React from "react";

import Icon from "@shared/components/Icon";

import type { EditorStep } from "./useEditorPlace";
import { STEPS } from "./useEditorPlace";
import { RowProblem, SrOnly, StepButton, StepList } from "./workspaceStyles";

const NAMES: Record<EditorStep, string> = { name: "Name", look: "Look", players: "Players" };

type Props = {
  step: EditorStep;
  /** The steps that still miss something, once the user went past them. */
  unfinished: ReadonlySet<EditorStep>;
  onOpen: (step: EditorStep) => void;
};

/** The steps of making a team. Any of them can be opened at any time. */
export const StepNav: React.FunctionComponent<Props> = ({ step, unfinished, onOpen }) => (
  <nav aria-label="Steps">
    <StepList>
      {STEPS.map((one, i) => (
        <li key={one}>
          <StepButton
            type="button"
            $done={i < STEPS.indexOf(step)}
            aria-current={one === step ? "step" : undefined}
            onClick={() => onOpen(one)}
            data-testid={`team-step-${one}`}
          >
            {i + 1}. {NAMES[one]}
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
