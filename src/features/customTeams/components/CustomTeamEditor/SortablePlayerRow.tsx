import * as React from "react";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Icon from "@shared/components/Icon";
import { theme } from "@shared/theme";

import type { EditorPlayer, EditorPlayerPatch } from "./editorState";
import {
  BATTER_POSITION_OPTIONS,
  HANDEDNESS_OPTIONS,
  PITCHER_POSITION_OPTIONS,
} from "./playerConstants";
import PlayerStatFields from "./PlayerStatFields";
import { isOverCap, playerSummary } from "./playerSummary";
import {
  FieldLabel,
  MetaGroup,
  NumberError,
  NumberInput,
  PlayerCard,
  PlayerHeader,
  PlayerMeta,
  ReadOnlyInput,
  RemoveBtn,
  SelectInput,
  SmallIconBtn,
  StatsSummary,
  StatsToggleRow,
  TextInput,
} from "./styles";

type Props = {
  player: EditorPlayer;
  isPitcher?: boolean;
  isExistingPlayer?: boolean;
  /** The number they are saved with, which they keep while the field is empty. */
  savedNumber?: number;
  /** The name of a teammate who wears the same number. */
  numberSharedWith?: string;
  onChange: (patch: EditorPlayerPatch) => void;
  onRemove: () => void;
  /** Called when the user clicks the export button. Undefined = no export button shown. */
  onExport?: () => void;
};

const SortablePlayerRow: React.FunctionComponent<Props> = ({
  player,
  isPitcher = false,
  isExistingPlayer = false,
  savedNumber,
  numberSharedWith,
  onChange,
  onRemove,
  onExport,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: player.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // A new player still needs everything set. The others show one line until asked.
  const [statsOpen, setStatsOpen] = React.useState(() => player.name.trim() === "");
  // Stats that stop the team from being saved must not be hidden.
  const mustShowStats = !isExistingPlayer && isOverCap(player);
  // They stay open once the total fits again, or the slider would go from under the finger.
  if (mustShowStats && !statsOpen) setStatsOpen(true);
  const showStats = statsOpen || mustShowStats;
  const statsId = `stats-${player.id}`;

  const numberErrorId = `number-error-${player.id}`;
  const positionOptions = isPitcher ? PITCHER_POSITION_OPTIONS : BATTER_POSITION_OPTIONS;

  return (
    <PlayerCard ref={setNodeRef} style={style} data-testid="custom-team-player-row">
      <PlayerHeader>
        <span
          {...attributes}
          {...listeners}
          aria-label={`Drag ${player.name || "player"} to reorder`}
          style={{
            cursor: isDragging ? "grabbing" : "grab",
            color: theme.colors.textHint,
            fontSize: "16px",
            flexShrink: 0,
            lineHeight: 1,
            padding: "10px 8px",
            touchAction: "none",
          }}
        >
          ⠿
        </span>
        {isExistingPlayer ? (
          <ReadOnlyInput
            value={player.name}
            readOnly
            aria-readonly="true"
            aria-label="Player name"
            style={{ flex: 1 }}
          />
        ) : (
          <TextInput
            value={player.name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              onChange({ name: e.target.value })
            }
            placeholder="Player name"
            aria-label="Player name"
            aria-invalid={!player.name.trim() ? "true" : undefined}
            style={{ flex: 1 }}
          />
        )}
        {onExport && (
          <SmallIconBtn
            type="button"
            onClick={onExport}
            aria-label="Export player"
            title="Export player"
            data-testid="export-player-button"
          >
            ↓ Export
          </SmallIconBtn>
        )}
        <RemoveBtn
          type="button"
          onClick={onRemove}
          aria-label={`Remove player ${player.name.trim()}`.trim()}
        >
          <Icon name="close" />
        </RemoveBtn>
      </PlayerHeader>
      <PlayerMeta>
        <MetaGroup>
          <FieldLabel htmlFor={`number-${player.id}`}>Number</FieldLabel>
          <NumberInput
            id={`number-${player.id}`}
            value={player.jerseyNumber ?? ""}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
              onChange({ jerseyNumber: digits === "" ? undefined : Number(digits) });
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder={savedNumber === undefined ? "Auto" : `${savedNumber}`}
            aria-invalid={numberSharedWith !== undefined}
            aria-describedby={numberSharedWith === undefined ? undefined : numberErrorId}
            data-testid="custom-team-player-number-input"
          />
        </MetaGroup>
        <MetaGroup>
          <FieldLabel htmlFor={`pos-${player.id}`}>Position</FieldLabel>
          <SelectInput
            id={`pos-${player.id}`}
            value={player.position}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              onChange({ position: e.target.value })
            }
            aria-label="Position"
            data-testid="custom-team-player-position-select"
          >
            <option value="">— select —</option>
            {positionOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
        <MetaGroup>
          <FieldLabel htmlFor={`hand-${player.id}`}>{isPitcher ? "Throws" : "Bats"}</FieldLabel>
          <SelectInput
            id={`hand-${player.id}`}
            value={player.handedness}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              onChange({ handedness: e.target.value as "R" | "L" | "S" })
            }
            aria-label={isPitcher ? "Throwing handedness" : "Batting handedness"}
            data-testid="custom-team-player-handedness-select"
          >
            {HANDEDNESS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectInput>
        </MetaGroup>
      </PlayerMeta>
      {numberSharedWith !== undefined && (
        <NumberError id={numberErrorId} role="status">
          {numberSharedWith || "A teammate"} also wears number {player.jerseyNumber}.
        </NumberError>
      )}
      <StatsToggleRow>
        <StatsSummary>{showStats ? "" : playerSummary(player)}</StatsSummary>
        {!mustShowStats && (
          <SmallIconBtn
            type="button"
            aria-expanded={showStats}
            aria-controls={statsId}
            aria-label={`${showStats ? "Close" : "Edit"} stats of ${player.name.trim() || "new player"}`}
            onClick={() => setStatsOpen(!showStats)}
            data-testid="custom-team-player-stats-toggle"
          >
            {showStats ? "Close stats" : "Edit stats"}
          </SmallIconBtn>
        )}
      </StatsToggleRow>
      <div id={statsId}>
        {showStats && (
          <PlayerStatFields
            player={player}
            isExistingPlayer={isExistingPlayer}
            onChange={onChange}
          />
        )}
      </div>
    </PlayerCard>
  );
};

export default SortablePlayerRow;
