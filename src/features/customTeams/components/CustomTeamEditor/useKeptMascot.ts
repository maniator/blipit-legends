import * as React from "react";

import { useLogoArt } from "@feat/teamLogos/hooks/useLogoArt";
import { logoTeamOf } from "@feat/teamLogos/logoTeam";

import { type EditorState, logoChoiceOf } from "./editorState";

type LogoArt = NonNullable<ReturnType<typeof useLogoArt>>;

const kept = (
  art: LogoArt,
  teamId: string,
  state: EditorState,
  saved: EditorState,
): EditorState => {
  const { name, city } = saved;
  const team = logoTeamOf({ id: teamId, name, city, logo: logoChoiceOf(saved) });
  return { ...state, mascot: art.mascotIdOf(team) };
};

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
): { state: EditorState; resolve: () => Promise<EditorState> } => {
  const art = useLogoArt();
  const isRenamed =
    saved && (saved.name.trim() !== state.name.trim() || saved.city.trim() !== state.city.trim());
  const isAutomatic = !state.mascot && !state.isMascotChosen;
  const needsKeptMascot = Boolean(saved && !saved.mascot && isRenamed && isAutomatic);
  const resolveWith = React.useCallback(
    (loaded: LogoArt) => (needsKeptMascot && saved ? kept(loaded, teamId, state, saved) : state),
    [needsKeptMascot, saved, state, teamId],
  );
  const resolvedState = React.useMemo(
    // One that was picked by hand and is gone now was taken off by the user.
    () => (art ? resolveWith(art) : state),
    [art, resolveWith, state],
  );
  const resolve = React.useCallback(async () => {
    if (!needsKeptMascot) return state;
    return resolveWith(art ?? (await import("@feat/teamLogos/art")));
  }, [art, needsKeptMascot, resolveWith, state]);
  return { state: resolvedState, resolve };
};
