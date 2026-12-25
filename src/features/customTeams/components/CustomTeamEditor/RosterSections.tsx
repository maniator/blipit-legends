import * as React from "react";

import type { Announcements } from "@dnd-kit/core";
import { DndContext, useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";

import type { PlayerLook } from "@storage/types";

import type { EditorAction, EditorPlayer, EditorState, RosterSection } from "./editorState";
import { openPositions } from "./editorState";
import { positionName } from "./playerConstants";
import PlayerRow from "./PlayerRow";
import { AddPlayerBtn, FormSection, SectionHeading, SectionHint } from "./styles";
import {
  BENCH_DROPPABLE_ID,
  closestPlayer,
  LINEUP_DROPPABLE_ID,
  useEditorDragHandlers,
} from "./useEditorDragHandlers";
import { RosterColumns, RosterList } from "./workspaceStyles";

const SECTIONS = {
  lineup: {
    title: "Lineup",
    add: "Add lineup player",
    addId: "custom-team-add-lineup-player-button",
  },
  bench: {
    title: "Bench",
    add: "Add bench player",
    addId: "custom-team-add-bench-player-button",
  },
  pitchers: {
    title: "Pitchers",
    add: "Add pitcher",
    addId: "custom-team-add-pitcher-button",
  },
} as const;

const DROPPABLE_IDS: Record<RosterSection, string> = {
  lineup: LINEUP_DROPPABLE_ID,
  bench: BENCH_DROPPABLE_ID,
  pitchers: "pitchers",
};

/** The id of a list's heading, to scroll and give focus to it. */
export const sectionHeadingId = (section: RosterSection): string => `roster-${section}`;

const lineupHint = (lineup: EditorState["lineup"]): string => {
  const open = openPositions(lineup);
  if (open.length === 0) return "In batting order. Drag to change it, or to swap with the bench.";
  if (open.length === 9) return "Nine hitters in batting order, one for each position.";
  return `In batting order. Still open: ${open.map(positionName).join(", ")}.`;
};

type SharedProps = {
  state: EditorState;
  savedNumbers: ReadonlyMap<string, number>;
  /** Players who stop the team from being saved. */
  faulty: ReadonlySet<string>;
  looks: ReadonlyMap<string, PlayerLook>;
  /** The team is in a season, so the players stay as they are. */
  isLocked: boolean;
  dispatch: React.Dispatch<EditorAction>;
  onOpenPlayer: (playerId: string) => void;
  onAddPlayer: (section: RosterSection) => void;
};

type SectionProps = SharedProps & {
  section: RosterSection;
  hint: string;
  dropRef?: (element: HTMLElement | null) => void;
};

const Section: React.FunctionComponent<SectionProps> = ({
  section,
  hint,
  dropRef,
  state,
  savedNumbers,
  faulty,
  looks,
  isLocked,
  onOpenPlayer,
  onAddPlayer,
}) => {
  const players: readonly EditorPlayer[] = state[section];
  const words = SECTIONS[section];
  const isFull = section === "lineup" && players.length >= 9;

  return (
    <FormSection ref={dropRef} data-testid={`custom-team-${section}-section`}>
      <SectionHeading id={sectionHeadingId(section)} tabIndex={-1}>
        {words.title}
      </SectionHeading>
      <SectionHint>{hint}</SectionHint>
      <SortableContext
        id={DROPPABLE_IDS[section]}
        items={players.map(({ id }) => id)}
        strategy={verticalListSortingStrategy}
      >
        <RosterList aria-labelledby={sectionHeadingId(section)}>
          {players.map((player, i) => (
            <PlayerRow
              key={player.id}
              player={player}
              order={section === "lineup" ? i + 1 : undefined}
              number={player.jerseyNumber ?? savedNumbers.get(player.id)}
              needsFixing={faulty.has(player.id)}
              face={looks.get(player.id)?.face}
              isChanged={Boolean(state.handPicked?.[player.id]?.length)}
              onOpen={() => onOpenPlayer(player.id)}
            />
          ))}
        </RosterList>
      </SortableContext>
      {!isFull && !isLocked && (
        <AddPlayerBtn type="button" data-testid={words.addId} onClick={() => onAddPlayer(section)}>
          + {words.add}
        </AddPlayerBtn>
      )}
    </FormSection>
  );
};

const LineupSection: React.FunctionComponent<SharedProps> = (props) => {
  const { setNodeRef } = useDroppable({ id: LINEUP_DROPPABLE_ID });
  return (
    <Section
      {...props}
      section="lineup"
      hint={lineupHint(props.state.lineup)}
      dropRef={setNodeRef}
    />
  );
};

const BenchSection: React.FunctionComponent<SharedProps> = (props) => {
  const { setNodeRef } = useDroppable({ id: BENCH_DROPPABLE_ID });
  return (
    <Section
      {...props}
      section="bench"
      hint="Hitters you can send in during a game. Optional."
      dropRef={setNodeRef}
    />
  );
};

/** Says who is moved and over whom, instead of their ids. */
const announcementsFor = ({ lineup, bench, pitchers }: EditorState): Announcements => {
  const everyone = [...lineup, ...bench, ...pitchers];
  const lists = { lineup, bench, pitchers };
  /** Like "over Nick Orr, lineup place 3 of 9". */
  const placeOf = (id: string | number): string => {
    for (const [title, list] of Object.entries(lists)) {
      const at = list.findIndex((player) => player.id === id);
      if (at !== -1) return `${nameOf(id)}, ${title} place ${at + 1} of ${list.length}`;
    }
    return nameOf(id);
  };
  const nameOf = (id: string | number): string => {
    if (id === LINEUP_DROPPABLE_ID) return "the lineup";
    if (id === BENCH_DROPPABLE_ID) return "the bench";
    return everyone.find((player) => player.id === id)?.name.trim() || "a new player";
  };
  return {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) => {
      if (!over) return undefined;
      // Said right after the start too, in place of the words above.
      if (active.id === over.id) return `Holding ${nameOf(active.id)}, in their own place.`;
      return `${nameOf(active.id)} is over ${placeOf(over.id)}.`;
    },
    onDragEnd: ({ active, over }) =>
      over ? `Dropped ${nameOf(active.id)} at ${placeOf(over.id)}.` : `${nameOf(active.id)} stays.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} stays.`,
  };
};

type Props = SharedProps & {
  /** The only list in view, where there is no room for all three. */
  only?: RosterSection;
};

/** Everybody on the team, one line each. A tap opens a player; dragging changes the order. */
export const RosterSections: React.FunctionComponent<Props> = ({ only, ...props }) => {
  const { state, dispatch } = props;
  const shows = (section: RosterSection) => !only || only === section;
  const { lineup, bench, pitchers } = state;
  const { sensors, handleLineupBenchDragEnd, handlePitchersDragEnd } = useEditorDragHandlers({
    lineup,
    bench,
    pitchers,
    dispatch,
  });
  const accessibility = { announcements: announcementsFor(state) };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestPlayer}
      onDragEnd={handleLineupBenchDragEnd}
      accessibility={accessibility}
    >
      <RosterColumns data-testid="lineup-bench-dnd-container">
        {shows("lineup") && <LineupSection {...props} />}
        <div>
          {shows("bench") && <BenchSection {...props} />}
          {shows("pitchers") && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestPlayer}
              onDragEnd={handlePitchersDragEnd}
              accessibility={accessibility}
            >
              <Section
                {...props}
                section="pitchers"
                hint="You need a starter to manage this team in a game, and relievers for when they tire."
              />
            </DndContext>
          )}
        </div>
      </RosterColumns>
    </DndContext>
  );
};
