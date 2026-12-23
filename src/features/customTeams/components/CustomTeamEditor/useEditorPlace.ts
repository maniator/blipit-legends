import * as React from "react";

import { useSearchParams } from "react-router";

/** The parts of the editor. "team" is the page a saved team opens on. */
export const STEPS = ["name", "look", "players"] as const;
export type EditorStep = (typeof STEPS)[number];
export type EditorPart = EditorStep | "team";

export interface EditorPlace {
  part: EditorPart;
  /** The player whose screen is open, on top of that part. */
  playerId?: string;
}

const isStep = (value: string | null): value is EditorStep => STEPS.some((step) => step === value);

/**
 * Which part of the editor is open. It is in the address, so that the browser's back button goes
 * to the part before instead of leaving the team.
 */
export const useEditorPlace = (start: EditorPart) => {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("part");
  const part = isStep(wanted) ? wanted : start;
  const playerId = params.get("player") ?? undefined;

  const go = React.useCallback(
    (place: EditorPlace, options?: { replace?: boolean }) =>
      setParams((before) => {
        const next = new URLSearchParams(before);
        next.delete("part");
        next.delete("player");
        if (place.part !== start) next.set("part", place.part);
        if (place.playerId) next.set("player", place.playerId);
        return next;
      }, options),
    [setParams, start],
  );
  return { part, playerId, go };
};
