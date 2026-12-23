import * as React from "react";

import type { LookWearer } from "@blipit/league";
import { playerLooks } from "@blipit/league";

import type { PlayerLook } from "@storage/types";

import type { EditorPlayer, EditorState } from "./editorState";
import { editorPlayerToTeamPlayer } from "./editorState";

const wearerOf = (player: EditorPlayer, look: PlayerLook | undefined): LookWearer =>
  editorPlayerToTeamPlayer({ ...player, look });

/**
 * How everybody on the roster looks, by player id. A saved look stays. Someone new keeps the face
 * they were first shown with, while their body follows their ratings until the team is saved.
 */
export const usePlayerLooks = (
  teamId: string,
  { lineup, bench, pitchers }: Pick<EditorState, "lineup" | "bench" | "pitchers">,
): ReadonlyMap<string, PlayerLook> => {
  const [shown] = React.useState(() => new Map<string, PlayerLook>());
  return React.useMemo(() => {
    const looks = playerLooks(teamId, {
      hitters: [...lineup, ...bench].map((p) => wearerOf(p, p.look ?? shown.get(p.id))),
      pitchers: pitchers.map((p) => wearerOf(p, p.look ?? shown.get(p.id))),
    });
    for (const player of [...lineup, ...bench, ...pitchers]) {
      const look = looks.get(player.id);
      if (!look || player.look) continue;
      const wearer = wearerOf(player, undefined);
      const isPitcher = player.role === "pitcher";
      const alone = playerLooks(teamId, {
        hitters: isPitcher ? [] : [wearer],
        pitchers: isPitcher ? [wearer] : [],
      }).get(player.id)!;
      const { height, bulk, softness } = alone;
      looks.set(player.id, { ...look, height, bulk, softness });
      shown.set(player.id, looks.get(player.id)!);
    }
    return looks;
  }, [teamId, lineup, bench, pitchers, shown]);
};
