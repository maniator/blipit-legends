import * as React from "react";

import type { EditorState } from "./editorState";
import { ProblemList } from "./styles";

/** Why the team can't be saved: one sentence, or a list when there is more to fix. */
export const ErrorText: React.FunctionComponent<{
  state: Pick<EditorState, "error" | "problems">;
}> = ({ state: { error, problems = [] } }) => {
  if (problems.length < 2) return error;
  return (
    <>
      {problems.length} things to fix before you can save:
      <ProblemList>
        {problems.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ProblemList>
    </>
  );
};
