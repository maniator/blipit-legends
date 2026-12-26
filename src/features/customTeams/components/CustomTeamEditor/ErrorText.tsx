import * as React from "react";

import type { EditorProblem } from "./editorState";
import { ProblemLink, ProblemList } from "./styles";

type Props = {
  /** What went wrong while saving or importing. */
  error: string;
  problems: readonly EditorProblem[];
  onOpen: (problem: EditorProblem) => void;
};

/** Why the team can't be saved. Each problem opens the place where it can be fixed. */
export const ErrorText: React.FunctionComponent<Props> = ({ error, problems, onOpen }) => (
  <>
    {error}
    {problems.length > 1 && `${problems.length} things to fix before you can save:`}
    {problems.length === 1 && "One thing to fix before you can save:"}
    {problems.length > 0 && (
      <ProblemList>
        {problems.map((problem) => (
          <li key={problem.text}>
            <ProblemLink type="button" onClick={() => onOpen(problem)}>
              {problem.text}
            </ProblemLink>
          </li>
        ))}
      </ProblemList>
    )}
  </>
);
