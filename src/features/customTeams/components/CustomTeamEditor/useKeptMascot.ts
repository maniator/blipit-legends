import * as React from "react";

import { useLogoArt } from "@feat/teamLogos/hooks/useLogoArt";
import { logoTeamOf } from "@feat/teamLogos/logoTeam";

import { type EditorState, logoChoiceOf } from "./editorState";

/**
 * A saved team keeps its mascot when it is renamed, although the name decided it. Picking another
 * one, or the one from the new name, still works.
 *
 * @param saved The team as it was. Leave it out for a new team, whose mascot follows the name.
 */
export const useKeptMascot = (
  teamId: string,
  state: EditorState,
  saved: EditorState | undefined,
): EditorState => {
  const art = useLogoArt();
  const isRenamed =
    saved && (saved.name.trim() !== state.name.trim() || saved.city.trim() !== state.city.trim());
  const isAutomatic = !state.mascot && !state.isMascotChosen;
  return React.useMemo(() => {
    // One that was picked by hand and is gone now was taken off by the user.
    if (!art || !saved || saved.mascot || !isRenamed || !isAutomatic) return state;
    const { name, city } = saved;
    const team = logoTeamOf({ id: teamId, name, city, logo: logoChoiceOf(saved) });
    return { ...state, mascot: art.mascotIdOf(team) };
  }, [art, teamId, state, saved, isRenamed, isAutomatic]);
};
