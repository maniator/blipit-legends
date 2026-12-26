import * as React from "react";

import { resolvePitcherHandedness } from "@feat/gameplay/context/handednessMatchup";
import { throwingHand } from "@shared/utils/throwingHand";

import type {
  EditorAction,
  EditorBatterPlayer,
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
import { InfoGrid } from "./playerStyles";
import { FieldLabel, GenerateBtn, MetaGroup, NumberError, SelectInput, TextInput } from "./styles";
import { SwapOffer } from "./workspaceStyles";

type Props = {
  state: EditorState;
  section: RosterSection;
  index: number;
  /** The number they are saved with, which they keep while the field is empty. */
  savedNumber?: number;
  /** Marks an empty name as wrong once the user tried to save. */
  tried: boolean;
  dispatch: React.Dispatch<EditorAction>;
  /** Tells people who can't see it what just changed. */
  onSay: (text: string) => void;
};

/** Nobody pitches with both hands here. */
const THROWING_OPTIONS = HANDEDNESS_OPTIONS.filter(({ value }) => value !== "S");

export const nameOf = ({ name }: EditorPlayer): string => name.trim() || "the new player";

/** Who a player is: their name, number, position, place and hands. */
export const InfoPanel: React.FunctionComponent<Props> = ({
  state,
  section,
  index,
  savedNumber,
  tried,
  dispatch,
  onSay,
}) => {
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
    swap: `swap-${player.id}`,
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

  const isStarter = section === "lineup";
  const isFull = lineup.length >= 9;
  const move = (toIndex: number) =>
    dispatch({
      type: "TRANSFER_PLAYER",
      fromSection: isStarter ? "lineup" : "bench",
      toSection: isStarter ? "bench" : "lineup",
      playerId: player.id,
      toIndex,
    });
  /** Only a full lineup needs somebody in return. */
  const others: readonly EditorBatterPlayer[] = isPitcher ? [] : isStarter ? bench : lineup;
  const swaps = isFull && others.length > 0;
  const moveAcross = () => {
    move(others.length);
    onSay(`${nameOf(player)} is ${isStarter ? "on the bench" : "in the lineup"}.`);
  };
  const swapWith = (otherId: string) => {
    const at = others.findIndex(({ id }) => id === otherId);
    if (at < 0) return;
    move(at);
    const [starter, substitute] = isStarter ? [others[at], player] : [player, others[at]];
    onSay(`${nameOf(starter)} is in the lineup, and ${nameOf(substitute)} is on the bench.`);
  };

  return (
    <>
      <InfoGrid $short>
        <MetaGroup>
          <FieldLabel htmlFor={ids.name}>Name</FieldLabel>
          <TextInput
            id={ids.name}
            value={player.name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => change({ name: e.target.value })}
            placeholder="First and last name"
            autoComplete="off"
            enterKeyHint="done"
            aria-required="true"
            aria-invalid={isUnnamed ? "true" : undefined}
            aria-describedby={isUnnamed ? ids.nameError : undefined}
            data-testid="custom-team-player-name-input"
          />
          {isUnnamed && <NumberError id={ids.nameError}>This player needs a name.</NumberError>}
        </MetaGroup>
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
      </InfoGrid>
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
      <InfoGrid>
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
      </InfoGrid>
      {swaps ? (
        <MetaGroup>
          <FieldLabel htmlFor={ids.swap}>
            {isStarter ? "Move to the bench, and start" : "Start in place of"}
          </FieldLabel>
          <SelectInput
            id={ids.swap}
            value=""
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => swapWith(e.target.value)}
            data-testid="custom-team-player-swap-select"
          >
            <option value="">Choose who</option>
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {[nameOf(other), positionName(other.position)].filter(Boolean).join(", ")}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
      ) : (
        !isPitcher && (
          <GenerateBtn type="button" onClick={moveAcross} data-testid="custom-team-move-across">
            {isStarter ? "Move to the bench" : "Move to the lineup"}
          </GenerateBtn>
        )
      )}
    </>
  );
};
