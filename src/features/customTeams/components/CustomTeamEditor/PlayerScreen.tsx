import * as React from "react";

import ConfirmWindow from "@shared/components/ConfirmWindow";

import type {
  EditorAction,
  EditorPlayer,
  EditorPlayerPatch,
  EditorState,
  RosterSection,
} from "./editorState";
import { numberSharedWith, openPositions } from "./editorState";
import {
  BATTER_POSITION_OPTIONS,
  HANDEDNESS_OPTIONS,
  PITCHER_POSITION_OPTIONS,
  positionName,
} from "./playerConstants";
import PlayerStatFields from "./PlayerStatFields";
import {
  FieldLabel,
  GenerateBtn,
  MetaGroup,
  NumberError,
  RemoveBtn,
  SelectInput,
  TextInput,
} from "./styles";
import { PlayerActions, PlayerFields, SwapOffer } from "./workspaceStyles";

type Props = {
  state: EditorState;
  section: RosterSection;
  index: number;
  /** A saved player's main ratings can't change any more. */
  isExistingPlayer: boolean;
  /** The number they are saved with, which they keep while the field is empty. */
  savedNumber?: number;
  /** Marks an empty name as wrong once the user tried to save. */
  tried: boolean;
  dispatch: React.Dispatch<EditorAction>;
  onExport: (player: EditorPlayer) => void;
  onRemoved: () => void;
};

const nameOf = ({ name }: EditorPlayer) => name.trim() || "the new player";

/** Everything about one player. The 3D picture beside it wears what is picked here. */
export const PlayerScreen: React.FunctionComponent<Props> = ({
  state,
  section,
  index,
  isExistingPlayer,
  savedNumber,
  tried,
  dispatch,
  onExport,
  onRemoved,
}) => {
  const [isRemoving, setIsRemoving] = React.useState(false);
  const { lineup, bench } = state;
  const player: EditorPlayer = state[section][index];
  const isPitcher = player.role === "pitcher";
  const ids = {
    name: `name-${player.id}`,
    number: `number-${player.id}`,
    position: `pos-${player.id}`,
    hand: `hand-${player.id}`,
    numberError: `number-error-${player.id}`,
  };
  const change = (patch: EditorPlayerPatch) =>
    dispatch({ type: "UPDATE_PLAYER", section, index, player: patch });

  const sameNumber = numberSharedWith(state, player);
  // Two starters at one position leave another one open, so the other can go there.
  const doubleAt =
    section === "lineup" && player.position
      ? lineup.findIndex(({ id, position }) => id !== player.id && position === player.position)
      : -1;
  const double = lineup[doubleAt];
  const [open] = openPositions(lineup);

  // Whoever has the same position makes room, or else the last one in the order.
  const samePosition = lineup.findIndex(({ position }) => position === player.position);
  const starterAt = samePosition === -1 ? lineup.length - 1 : samePosition;
  const isFull = lineup.length >= 9;
  const move = (toSection: "lineup" | "bench", toIndex: number) =>
    dispatch({
      type: "TRANSFER_PLAYER",
      fromSection: toSection === "lineup" ? "bench" : "lineup",
      toSection,
      playerId: player.id,
      toIndex,
    });

  return (
    <div data-testid="custom-team-player-screen">
      <MetaGroup>
        <FieldLabel htmlFor={ids.name}>Name</FieldLabel>
        <TextInput
          id={ids.name}
          value={player.name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => change({ name: e.target.value })}
          placeholder="First and last name"
          autoComplete="off"
          aria-invalid={tried && !player.name.trim() ? "true" : undefined}
          data-testid="custom-team-player-name-input"
        />
      </MetaGroup>
      <PlayerFields>
        <MetaGroup>
          <FieldLabel htmlFor={ids.number}>Number</FieldLabel>
          <TextInput
            id={ids.number}
            value={player.jerseyNumber ?? ""}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
              change({ jerseyNumber: digits === "" ? undefined : Number(digits) });
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder={savedNumber === undefined ? "Auto" : `${savedNumber}`}
            aria-invalid={sameNumber !== undefined}
            aria-describedby={sameNumber && ids.numberError}
            data-testid="custom-team-player-number-input"
          />
        </MetaGroup>
        <MetaGroup>
          <FieldLabel htmlFor={ids.position}>Position</FieldLabel>
          <SelectInput
            id={ids.position}
            value={player.position}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              change({ position: e.target.value })
            }
            data-testid="custom-team-player-position-select"
          >
            <option value="">Choose one</option>
            {(isPitcher ? PITCHER_POSITION_OPTIONS : BATTER_POSITION_OPTIONS).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
        <MetaGroup>
          <FieldLabel htmlFor={ids.hand}>{isPitcher ? "Throws" : "Bats"}</FieldLabel>
          <SelectInput
            id={ids.hand}
            value={player.handedness}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              change({ handedness: e.target.value as EditorPlayer["handedness"] })
            }
            data-testid="custom-team-player-handedness-select"
          >
            {HANDEDNESS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
      </PlayerFields>
      <div role="status">
        {sameNumber && (
          <NumberError id={ids.numberError}>
            {sameNumber.name.trim() || "A teammate"} also wears number {player.jerseyNumber}.
          </NumberError>
        )}
        {double && (
          <SwapOffer data-testid="custom-team-position-taken">
            <span>
              {positionName(player.position)} is already taken by {nameOf(double)}.
            </span>
            {open && (
              <GenerateBtn
                type="button"
                onClick={() =>
                  dispatch({
                    type: "UPDATE_PLAYER",
                    section: "lineup",
                    index: doubleAt,
                    player: { position: open },
                  })
                }
                data-testid="custom-team-swap-positions"
              >
                Move {nameOf(double)} to {positionName(open)}
              </GenerateBtn>
            )}
          </SwapOffer>
        )}
      </div>

      <PlayerStatFields player={player} isExistingPlayer={isExistingPlayer} onChange={change} />

      <PlayerActions>
        {section === "lineup" && (
          <GenerateBtn type="button" onClick={() => move("bench", bench.length)}>
            Move to the bench
          </GenerateBtn>
        )}
        {section === "bench" && (
          <GenerateBtn
            type="button"
            onClick={() => move("lineup", isFull ? starterAt : lineup.length)}
          >
            {isFull ? `Start in place of ${nameOf(lineup[starterAt])}` : "Move to the lineup"}
          </GenerateBtn>
        )}
        <GenerateBtn
          type="button"
          onClick={() => onExport(player)}
          data-testid="export-player-button"
        >
          ↓ Export
        </GenerateBtn>
        <RemoveBtn
          type="button"
          onClick={() => setIsRemoving(true)}
          data-testid="custom-team-remove-player-button"
        >
          Remove
        </RemoveBtn>
      </PlayerActions>
      {isRemoving && (
        <ConfirmWindow
          title={`Remove ${nameOf(player)}?`}
          goAhead="Remove"
          wayOut="Cancel"
          onClose={() => setIsRemoving(false)}
          onGoAhead={() => {
            dispatch({ type: "REMOVE_PLAYER", section, index });
            onRemoved();
          }}
        >
          They leave this team once you save it.
        </ConfirmWindow>
      )}
    </div>
  );
};
