import * as React from "react";

import { resolvePitcherHandedness } from "@feat/gameplay/context/handednessMatchup";
import ConfirmWindow from "@shared/components/ConfirmWindow";
import { throwingHand } from "@shared/utils/throwingHand";

import type { PlayerLook } from "@storage/types";

import type {
  EditorAction,
  EditorPlayer,
  EditorPlayerPatch,
  EditorState,
  RosterSection,
} from "./editorState";
import { numberSharedWith, openPositions } from "./editorState";
import { PlayerAppearance } from "./PlayerAppearance";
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
  look?: PlayerLook;
  /** Marks an empty name as wrong once the user tried to save. */
  tried: boolean;
  dispatch: React.Dispatch<EditorAction>;
  onExport: (player: EditorPlayer) => void;
  onRemoved: () => void;
  /** Tells people who can't see it what just changed. */
  onSay: (text: string) => void;
};

/** Nobody pitches with both hands here. */
const THROWING_OPTIONS = HANDEDNESS_OPTIONS.filter(({ value }) => value !== "S");

const nameOf = ({ name }: EditorPlayer) => name.trim() || "the new player";

/** Everything about one player. The 3D picture beside it wears what is picked here. */
export const PlayerScreen: React.FunctionComponent<Props> = ({
  state,
  section,
  index,
  isExistingPlayer,
  savedNumber,
  look,
  tried,
  dispatch,
  onExport,
  onRemoved,
  onSay,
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
    throwingHand: `throwing-hand-${player.id}`,
    numberError: `number-error-${player.id}`,
    nameError: `name-error-${player.id}`,
    place: `place-${player.id}`,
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
  // The place this player just left is the natural one for whoever they take over from.
  const openNow = openPositions(lineup);
  const [leftOpen, setLeftOpen] = React.useState("");
  const open = openNow.includes(leftOpen) ? leftOpen : openNow[0];
  const positionField = React.useRef<HTMLSelectElement>(null);
  const isUnnamed = tried && !player.name.trim();
  const list: readonly EditorPlayer[] = state[section];
  const reorder = (to: number) => {
    const orderedIds = list.map(({ id }) => id).filter((id) => id !== player.id);
    orderedIds.splice(to, 0, player.id);
    dispatch({ type: "REORDER", section, orderedIds });
  };

  // Whoever has the same position makes room, or else the last one in the order.
  const samePosition = lineup.findIndex(({ position }) => position === player.position);
  const starterAt = samePosition === -1 ? lineup.length - 1 : samePosition;
  const isFull = lineup.length >= 9;
  const isStarter = section === "lineup";
  const moveAcross = () => {
    const replaced = !isStarter && isFull ? lineup[starterAt] : undefined;
    dispatch({
      type: "TRANSFER_PLAYER",
      fromSection: isStarter ? "lineup" : "bench",
      toSection: isStarter ? "bench" : "lineup",
      playerId: player.id,
      toIndex: isStarter ? bench.length : isFull ? starterAt : lineup.length,
    });
    onSay(
      isStarter
        ? `${nameOf(player)} is on the bench.`
        : `${nameOf(player)} is in the lineup${replaced ? `, and ${nameOf(replaced)} is on the bench` : ""}.`,
    );
  };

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
          aria-required="true"
          aria-invalid={isUnnamed ? "true" : undefined}
          aria-describedby={isUnnamed ? ids.nameError : undefined}
          data-testid="custom-team-player-name-input"
        />
        {isUnnamed && <NumberError id={ids.nameError}>This player needs a name.</NumberError>}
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
            ref={positionField}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              setLeftOpen(player.position);
              change({ position: e.target.value });
            }}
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
            value={
              isPitcher ? resolvePitcherHandedness(player.handedness, player.id) : player.handedness
            }
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
              const handedness = e.target.value as EditorPlayer["handedness"];
              change({
                handedness,
                ...(!isPitcher &&
                  handedness === "S" &&
                  player.throwingHand === undefined && {
                    throwingHand: throwingHand(player.handedness),
                  }),
              });
            }}
            data-testid="custom-team-player-handedness-select"
          >
            {(isPitcher ? THROWING_OPTIONS : HANDEDNESS_OPTIONS).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
        {!isPitcher && (
          <MetaGroup>
            <FieldLabel htmlFor={ids.throwingHand}>Throws</FieldLabel>
            <SelectInput
              id={ids.throwingHand}
              value={player.throwingHand ?? ""}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                change({ throwingHand: (e.target.value || undefined) as "L" | "R" | undefined })
              }
              data-testid="custom-team-player-throwing-hand-select"
            >
              <option value="">
                Automatic ({throwingHand(player.handedness) === "L" ? "Left" : "Right"})
              </option>
              {THROWING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectInput>
          </MetaGroup>
        )}
        {list.length > 1 && (
          <MetaGroup>
            <FieldLabel htmlFor={ids.place}>{isStarter ? "Batting place" : "Place"}</FieldLabel>
            <SelectInput
              id={ids.place}
              value={index}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                reorder(Number(e.target.value))
              }
              data-testid="custom-team-player-place-select"
            >
              {list.map(({ id }, i) => (
                <option key={id} value={i}>
                  {i + 1} of {list.length}
                </option>
              ))}
            </SelectInput>
          </MetaGroup>
        )}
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
                onClick={() => {
                  dispatch({
                    type: "UPDATE_PLAYER",
                    section: "lineup",
                    index: doubleAt,
                    player: { position: open },
                  });
                  onSay(`${nameOf(double)} now plays ${positionName(open)}.`);
                  // The button goes away with the problem.
                  positionField.current?.focus();
                }}
                data-testid="custom-team-swap-positions"
              >
                Move {nameOf(double)} to {positionName(open)}
              </GenerateBtn>
            )}
          </SwapOffer>
        )}
      </div>

      <PlayerStatFields player={player} isExistingPlayer={isExistingPlayer} onChange={change} />
      {look ? (
        <PlayerAppearance look={look} onChange={(next) => change({ look: next })} onSay={onSay} />
      ) : (
        <p role="status">This player&apos;s appearance is unavailable.</p>
      )}

      <PlayerActions>
        {!isPitcher && (
          <GenerateBtn type="button" onClick={moveAcross}>
            {isStarter
              ? "Move to the bench"
              : isFull
                ? `Start in place of ${nameOf(lineup[starterAt])}`
                : "Move to the lineup"}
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
            onSay(`${nameOf(player)} is removed.`);
            onRemoved();
          }}
        >
          They leave this team once you save it.
        </ConfirmWindow>
      )}
    </div>
  );
};
