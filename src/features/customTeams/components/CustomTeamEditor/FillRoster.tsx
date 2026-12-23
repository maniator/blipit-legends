import * as React from "react";

import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import Icon from "@shared/components/Icon";

import type { EditorAction, EditorState } from "./editorState";
import { openSpots } from "./editorState";
import { FieldHint, GenerateBtn } from "./styles";
import { FillCard } from "./workspaceStyles";

// Seeded from the clock so that each visit makes other teams, and so does each click.
let generated = Date.now() | 0;
const draft = () => generateDefaultCustomTeamDraft(++generated);

type Props = { state: EditorState; dispatch: React.Dispatch<EditorAction> };

const playersIn = ({ lineup, bench, pitchers }: EditorState): number =>
  lineup.length + bench.length + pitchers.length;

/** A whole random team, for whoever wants to play and not to choose. */
export const WholeTeam: React.FunctionComponent<Props> = ({ state, dispatch }) => {
  const count = playersIn(state);
  return (
    <>
      <GenerateBtn
        type="button"
        onClick={() => dispatch({ type: "APPLY_DRAFT", draft: draft() })}
        data-testid="custom-team-regenerate-defaults-button"
      >
        <Icon name="random" />{" "}
        {count > 0 ? "Make another whole team" : "Make the whole team for me"}
      </GenerateBtn>
      <FieldHint role="status">
        {state.isRandomRoster
          ? `${count} players are ready. Save now, or look through the steps first.`
          : count > 0
            ? "New players replace yours. The name and city you typed stay."
            : "A name and 18 players, ready to play. What you typed stays, and you can change the rest."}
      </FieldHint>
    </>
  );
};

/** Fills what is still missing with random players, and can take that back. */
export const FillRoster: React.FunctionComponent<Props> = ({ state, dispatch }) => {
  const open = openSpots(state);
  const count = open.lineup.length + open.bench + open.pitchers;
  const canUndo = !!state.replacedRosters?.length;
  if (count === 0 && !canUndo) return null;
  return (
    <FillCard>
      <p role="status">
        {count === 0
          ? "Your roster is complete."
          : `${count} ${count === 1 ? "spot is" : "spots are"} still open.`}
      </p>
      {count > 0 && (
        <GenerateBtn
          type="button"
          onClick={() => dispatch({ type: "FILL_ROSTER", draft: draft() })}
          data-testid="custom-team-fill-roster-button"
        >
          <Icon name="random" /> {playersIn(state) > 0 ? "Fill the rest" : "Fill them for me"}
        </GenerateBtn>
      )}
      {canUndo && (
        <GenerateBtn
          type="button"
          onClick={() => dispatch({ type: "UNDO_DRAFT" })}
          data-testid="custom-team-undo-generate-button"
        >
          Bring back my last roster
        </GenerateBtn>
      )}
    </FillCard>
  );
};
