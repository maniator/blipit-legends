import * as React from "react";

import type { UniformShot } from "@blipit/scene3d/renderer/UniformScene";

import type { PlayerLook } from "@storage/types";

import type { EditorPlayer, EditorState } from "./editorState";
import { hitterBudgetOf } from "./editorState";
import type { GearInView } from "./GearPanel";
import { isLookPart, type LookPart, type PlayerTab } from "./playerParts";
import { HITTER_STAT_CAP, hitterStatTotal, PITCHER_STAT_CAP, pitcherStatTotal } from "./statBudget";

type Options = {
  state: EditorState;
  player?: EditorPlayer;
  looks: ReadonlyMap<string, PlayerLook>;
  savedNumbers: ReadonlyMap<string, number>;
  isExistingPlayer: boolean;
  isLocked: boolean;
};

const GEAR_SHOTS: Record<GearInView, UniformShot> = {
  legs: "legs",
  sleeves: "hands",
  glove: "hands",
  bat: "hands",
};

const shotOf = (tab: PlayerTab, gear: GearInView | undefined): UniformShot => {
  if (tab === "face") return "face";
  if (tab === "body") return "whole";
  if (tab === "gear") return gear ? GEAR_SHOTS[gear] : "whole";
  return "waist";
};

const pointsText = (player: EditorPlayer): string => {
  const isPitcher = player.role === "pitcher";
  const total = isPitcher
    ? pitcherStatTotal(player.velocity, player.control, player.movement)
    : hitterStatTotal(hitterBudgetOf(player).stats);
  const cap = isPitcher ? PITCHER_STAT_CAP : HITTER_STAT_CAP;
  return `${total} of ${cap} points${total > cap ? `, ${total - cap} too many` : ""}`;
};

/** What the picture of the open player is about: the tab, the gear in view, and how they were. */
export const usePlayerView = ({
  state,
  player,
  looks,
  savedNumbers,
  isExistingPlayer,
  isLocked,
}: Options) => {
  // Whoever opens next is on the same tab, so that one thing can be changed for everybody.
  const [tab, setTab] = React.useState<PlayerTab>("info");
  const [gear, setGear] = React.useState<GearInView>();
  const [openedLooks] = React.useState(() => new Map<string, PlayerLook>());

  const look = player && looks.get(player.id);
  if (player && look && !openedLooks.has(player.id)) openedLooks.set(player.id, look);
  const before = player && openedLooks.get(player.id);
  const lookText = JSON.stringify(look);
  const isLookChanged = Boolean(before) && JSON.stringify(before) !== lookText;

  // Any change, another tab and another player bring the look of now back.
  const now = `${player?.id} ${tab} ${lookText}`;
  const [beforeAt, setBeforeAt] = React.useState("");
  const showsBefore = isLookChanged && beforeAt === now;
  const shownLooks = React.useMemo(
    () => (showsBefore && player && before ? new Map(looks).set(player.id, before) : looks),
    [showsBefore, player, before, looks],
  );

  const part: LookPart | undefined = isLookPart(tab) ? tab : undefined;
  const { lineup, bench, pitchers } = state;
  const twin =
    tab === "face" && look
      ? [...lineup, ...bench, ...pitchers].find(
          ({ id }) => id !== player.id && looks.get(id)?.face === look.face,
        )
      : undefined;
  const twinNumber = twin && (twin.jerseyNumber ?? savedNumbers.get(twin.id));

  const message = (): string => {
    if (!player) return "";
    if (isLocked) return "Locked until the season ends";
    if (showsBefore) return "This is how they looked before";
    if (tab === "ratings" && !isExistingPlayer) return pointsText(player);
    if (twin)
      return `${twin.name.trim() || "A new player"}${twinNumber === undefined ? "" : `, #${twinNumber},`} has this face too`;
    return "";
  };

  return {
    tab,
    /** The part of the look that this tab is about, if it is about one. */
    part,
    openTab: (next: PlayerTab) => {
      setTab(next);
      setGear(undefined);
    },
    showGear: setGear,
    shot: shotOf(tab, gear),
    withBat: tab === "gear" && gear === "bat",
    look,
    before,
    isLookChanged,
    showsBefore,
    toggleBefore: () => setBeforeAt(showsBefore ? "" : now),
    shownLooks,
    message: message(),
  };
};
