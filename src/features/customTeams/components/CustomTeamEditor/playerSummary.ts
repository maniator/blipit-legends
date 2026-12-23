import type { EditorPlayer } from "./editorState";
import { hitterBudgetOf } from "./editorState";
import { pitcherRemaining } from "./statBudget";

/** A player's main stats on one line, for a card whose sliders are closed. */
export const playerSummary = (player: EditorPlayer): string => {
  const stats =
    player.role === "pitcher"
      ? { Velocity: player.velocity, Control: player.control, Movement: player.movement }
      : {
          Contact: player.contact,
          Power: player.power,
          Speed: player.speed,
          Fielding: hitterBudgetOf(player).stats.fielding,
        };
  return Object.entries(stats)
    .map(([label, value]) => `${label} ${value}`)
    .join(" · ");
};

export const isOverCap = (player: EditorPlayer): boolean =>
  player.role === "pitcher"
    ? pitcherRemaining(player.velocity, player.control, player.movement) < 0
    : hitterBudgetOf(player).overCap;
