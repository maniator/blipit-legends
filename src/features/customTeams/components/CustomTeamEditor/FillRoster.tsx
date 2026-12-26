import * as React from "react";

import { countMissing, FULL_ROSTER_SIZE } from "@blipit/league";
import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import Icon from "@shared/components/Icon";

import type { EditorAction, EditorState } from "./editorState";
import { listEditorProblems, openSpots } from "./editorState";
import { FieldHint, GenerateBtn } from "./styles";
import { FillCard } from "./workspaceStyles";

// Seeded from the clock so that each visit makes other teams, and so does each click.
let generated = Date.now() | 0;
const draft = () => generateDefaultCustomTeamDraft(++generated);

/** A name that no other team has, as long as there is one. */
const draftWithNewName = (takenNames: ReadonlySet<string>) => {
  let made = draft();
  for (let i = 0; i < 50 && takenNames.has(made.name.toLowerCase()); i++) made = draft();
  return made;
};

type Props = { state: EditorState; dispatch: React.Dispatch<EditorAction> };
type WholeTeamProps = Props & {
  /** Of the other teams, in lower case. */
  takenNames: ReadonlySet<string>;
};
type FillProps = Props & { savedNumbers: ReadonlyMap<string, number> };

const playersIn = ({ lineup, bench, pitchers }: EditorState): number =>
  lineup.length + bench.length + pitchers.length;

/** A whole random team, for whoever wants to play and not to choose. */
export const WholeTeam: React.FunctionComponent<WholeTeamProps> = ({
  state,
  takenNames,
  dispatch,
}) => {
  const count = playersIn(state);
  return (
    <>
      <GenerateBtn
        type="button"
        onClick={() => dispatch({ type: "APPLY_DRAFT", draft: draftWithNewName(takenNames) })}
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
            : `A name and ${FULL_ROSTER_SIZE} players, ready to play. What you typed stays, and you can change the rest.`}
      </FieldHint>
    </>
  );
};

/** Fills what is still missing with random players, and can take that back. */
export const FillRoster: React.FunctionComponent<FillProps> = ({
  state,
  savedNumbers,
  dispatch,
}) => {
  const card = React.useRef<HTMLDivElement>(null);
  const isPressed = React.useRef(false);
  React.useEffect(() => {
    if (!isPressed.current) return;
    isPressed.current = false;
    // The pressed button may have gone, and focus with it.
    if (document.activeElement === document.body) card.current?.querySelector("button")?.focus();
  });
  const open = openSpots(state);
  const count = countMissing(open);
  const canUndo = !!state.replacedRosters?.length;
  if (count === 0 && !canUndo) return null;
  const mustFill = open.lineup.length > 0 || state.pitchers.length === 0;
  const isReady = !listEditorProblems(state).some(({ part }) => part === "players");
  const spots = `${count} ${count === 1 ? "spot" : "spots"}`;
  return (
    <FillCard ref={card} $urgent={mustFill}>
      <p role="status">
        {count === 0
          ? "Your roster is complete."
          : !isReady
            ? `${spots} still open.`
            : `Ready to play. ${spots} left on the bench or for pitchers, if you want more.`}
      </p>
      {count > 0 && (
        <GenerateBtn
          type="button"
          onClick={() => {
            isPressed.current = true;
            dispatch({ type: "FILL_ROSTER", draft: draft(), savedNumbers });
          }}
          data-testid="custom-team-fill-roster-button"
        >
          <Icon name="random" /> {playersIn(state) > 0 ? "Fill the rest" : "Fill them for me"}
        </GenerateBtn>
      )}
      {canUndo && (
        <GenerateBtn
          type="button"
          onClick={() => {
            isPressed.current = true;
            dispatch({ type: "UNDO_DRAFT" });
          }}
          data-testid="custom-team-undo-generate-button"
        >
          Bring back my last roster
        </GenerateBtn>
      )}
    </FillCard>
  );
};
