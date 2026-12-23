import * as React from "react";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Icon from "@shared/components/Icon";

import type { EditorPlayer } from "./editorState";
import { positionName } from "./playerConstants";
import { isOverCap, playerSummary } from "./playerSummary";
import {
  CardDetail,
  Chevron,
  DragHandle,
  Grip,
  OpenRow,
  RowItem,
  RowName,
  RowNumber,
  RowPosition,
  RowProblem,
  SrOnly,
} from "./workspaceStyles";

type Props = {
  player: EditorPlayer;
  /** Their place in the batting order. */
  order?: number;
  number?: number;
  needsFixing: boolean;
  onOpen: () => void;
};

/** The id of the button that opens a player, to give focus back to it. */
export const openButtonId = (playerId: string): string => `open-player-${playerId}`;

/** One line for each player. A tap opens the player; the handle moves them. */
const PlayerRow: React.FunctionComponent<Props> = ({
  player,
  order,
  number,
  needsFixing,
  onOpen,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: player.id,
  });
  const name = player.name.trim() || "New player";

  return (
    <RowItem
      ref={setNodeRef}
      $dragged={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid="custom-team-player-row"
    >
      <DragHandle type="button" {...attributes} {...listeners} aria-label={`Move ${name}`}>
        <Grip aria-hidden="true">⠿</Grip>
        {order}
      </DragHandle>
      <OpenRow
        type="button"
        id={openButtonId(player.id)}
        onClick={onOpen}
        data-testid="custom-team-open-player"
      >
        <RowPosition>
          <span aria-hidden="true">{player.position || "–"}</span>
          <SrOnly>{positionName(player.position) || "No position"}, </SrOnly>
        </RowPosition>
        <RowName>
          {name}
          {(needsFixing || isOverCap(player)) && (
            <RowProblem>
              {" "}
              <Icon name="warning" />
              <SrOnly>, needs fixing</SrOnly>
            </RowProblem>
          )}
          <CardDetail>{playerSummary(player)}</CardDetail>
        </RowName>
        <RowNumber>
          {number !== undefined && (
            <>
              <SrOnly>number {number}</SrOnly>
              <span aria-hidden="true">#{number}</span>
            </>
          )}
        </RowNumber>
        <Chevron aria-hidden="true">›</Chevron>
      </OpenRow>
    </RowItem>
  );
};

export default PlayerRow;
