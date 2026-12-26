import * as React from "react";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Icon from "@shared/components/Icon";

import type { EditorPlayer } from "./editorState";
import { facePosition } from "./faceCatalog";
import { positionName } from "./playerConstants";
import { ChangedDot } from "./playerStyles";
import { isOverCap, playerSummary } from "./playerSummary";
import {
  Chevron,
  DragHandle,
  Grip,
  OpenRow,
  RowDetail,
  RowFace,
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
  /** The face they have. */
  face?: string;
  /** Something about their look was picked by hand. */
  isChanged: boolean;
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
  face,
  isChanged,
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
        {face && <RowFace $at={facePosition(face)} />}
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
          {isChanged && (
            <>
              <ChangedDot />
              <SrOnly>, look changed</SrOnly>
            </>
          )}
          <RowDetail>{playerSummary(player)}</RowDetail>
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
