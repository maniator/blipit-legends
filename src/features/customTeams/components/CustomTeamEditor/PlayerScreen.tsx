import * as React from "react";

import type { PlayerLook } from "@storage/types";

import { BodyPanel } from "./BodyPanel";
import type { EditorAction, EditorPlayer, EditorState, RosterSection } from "./editorState";
import { FacePanel, type FaceWearer } from "./FacePanel";
import { type GearInView, GearPanel } from "./GearPanel";
import { InfoPanel } from "./InfoPanel";
import { type LookPart, PLAYER_TABS, type PlayerTab } from "./playerParts";
import PlayerStatFields from "./PlayerStatFields";
import { PlayerPanel } from "./playerStyles";
import { tabId, Tabs } from "./Tabs";
import { Scroller } from "./workspaceStyles";

type Props = {
  state: EditorState;
  section: RosterSection;
  index: number;
  tab: PlayerTab;
  onOpenTab: (tab: PlayerTab) => void;
  /** A saved player's main ratings can't change any more. */
  isExistingPlayer: boolean;
  /** The team is in a season, so nothing about its players can change. */
  isLocked: boolean;
  look?: PlayerLook;
  looks: ReadonlyMap<string, PlayerLook>;
  savedNumbers: ReadonlyMap<string, number>;
  /** Marks an empty name as wrong once the user tried to save. */
  tried: boolean;
  dispatch: React.Dispatch<EditorAction>;
  /** The gear that was just changed, for the picture to show it. */
  onShowGear: (shows: GearInView) => void;
  /** Tells people who can't see it what just changed. */
  onSay: (text: string) => void;
  /** What stops the team from being saved, when it is about this player. */
  children?: React.ReactNode;
};

const PANEL_ID = "player-panel";

/** The first teammate with each face, apart from this player. */
const wearersOf = (
  { lineup, bench, pitchers }: EditorState,
  playerId: string,
  looks: ReadonlyMap<string, PlayerLook>,
  savedNumbers: ReadonlyMap<string, number>,
): ReadonlyMap<string, FaceWearer> => {
  const wearers = new Map<string, FaceWearer>();
  for (const { id, name, jerseyNumber } of [...lineup, ...bench, ...pitchers]) {
    const face = looks.get(id)?.face;
    if (id === playerId || !face || wearers.has(face)) continue;
    wearers.set(face, {
      name: name.trim() || "A new player",
      number: jerseyNumber ?? savedNumbers.get(id),
    });
  }
  return wearers;
};

/** Everything about one player, on tabs. The 3D picture above or beside it shows what is picked. */
export const PlayerScreen: React.FunctionComponent<Props> = ({
  state,
  section,
  index,
  tab,
  onOpenTab,
  isExistingPlayer,
  isLocked,
  look,
  looks,
  savedNumbers,
  tried,
  dispatch,
  onShowGear,
  onSay,
  children,
}) => {
  const player: EditorPlayer = state[section][index];
  const changeLook = (picked: LookPart) => (next: PlayerLook) =>
    dispatch({ type: "UPDATE_PLAYER", section, index, player: { look: next }, picked });
  const changed = React.useMemo(
    () => new Set<string>(state.handPicked?.[player.id]),
    [state.handPicked, player.id],
  );

  const lookPanel = () => {
    if (!look) return <p role="status">This player’s appearance is unavailable.</p>;
    if (tab === "face")
      return (
        <FacePanel
          look={look}
          wearers={wearersOf(state, player.id, looks, savedNumbers)}
          onChange={changeLook("face")}
        />
      );
    if (tab === "body") return <BodyPanel look={look} onChange={changeLook("body")} />;
    return (
      <GearPanel
        look={look}
        onChange={(next, shows) => {
          onShowGear(shows);
          changeLook("gear")(next);
        }}
      />
    );
  };

  return (
    <>
      <Tabs
        label="Player"
        tabs={PLAYER_TABS}
        open={tab}
        panelId={PANEL_ID}
        changed={changed}
        testId="player-tab"
        onOpen={onOpenTab}
      />
      <Scroller
        role="tabpanel"
        id={PANEL_ID}
        aria-labelledby={tabId(PANEL_ID, tab)}
        data-testid="custom-team-player-screen"
      >
        {children}
        <PlayerPanel disabled={isLocked}>
          {tab === "info" ? (
            <InfoPanel
              state={state}
              section={section}
              index={index}
              savedNumber={savedNumbers.get(player.id)}
              tried={tried}
              dispatch={dispatch}
              onSay={onSay}
            />
          ) : tab === "ratings" ? (
            <PlayerStatFields
              player={player}
              isExistingPlayer={isExistingPlayer}
              onChange={(patch) =>
                dispatch({ type: "UPDATE_PLAYER", section, index, player: patch })
              }
            />
          ) : (
            lookPanel()
          )}
        </PlayerPanel>
      </Scroller>
    </>
  );
};
