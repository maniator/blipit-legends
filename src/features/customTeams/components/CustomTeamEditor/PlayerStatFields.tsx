import * as React from "react";

import {
  DEFAULT_BATTING_STAMINA,
  DEFAULT_PITCHING_STAMINA,
} from "@feat/customTeams/storage/customTeamSanitizers";
import { estimatedFielding } from "@shared/utils/fielding";

import type { EditorPlayer, EditorPlayerPatch } from "./editorState";
import {
  HITTER_STAT_CAP,
  hitterRemaining,
  hitterStatTotal,
  PITCHER_STAT_CAP,
  pitcherRemaining,
  pitcherStatTotal,
} from "./statBudget";
import {
  FieldHint,
  IdentityLockHint,
  StaminaSectionDivider,
  StaminaSectionLabel,
  StatBudgetRow,
  StatInput,
  StatLabel,
  StatRow,
  StatsGrid,
  StatValue,
  UseEstimateBtn,
} from "./styles";

type Props = {
  player: EditorPlayer;
  /** When true, stat sliders are disabled — stats are immutable after player creation. */
  isExistingPlayer?: boolean;
  onChange: (patch: EditorPlayerPatch) => void;
};

const PlayerStatFields: React.FunctionComponent<Props> = ({
  player,
  isExistingPlayer = false,
  onChange,
}) => {
  const isPitcher = player.role === "pitcher";
  const asPitcher = player.role === "pitcher" ? player : null;
  const asBatter = player.role === "batter" ? player : null;

  const vel = asPitcher?.velocity ?? 0;
  const ctrl = asPitcher?.control ?? 0;
  const mov = asPitcher?.movement ?? 0;
  const pitcherTotal = pitcherStatTotal(vel, ctrl, mov);
  const pitcherRem = pitcherRemaining(vel, ctrl, mov);
  const pitcherOverCap = pitcherRem < 0;

  const hitterTotal = hitterStatTotal(
    asBatter?.contact ?? 0,
    asBatter?.power ?? 0,
    asBatter?.speed ?? 0,
  );
  const hitterRem = hitterRemaining(
    asBatter?.contact ?? 0,
    asBatter?.power ?? 0,
    asBatter?.speed ?? 0,
  );
  const hitterOverCap = hitterRem < 0;

  const overCap = isPitcher ? pitcherOverCap : hitterOverCap;
  const total = isPitcher ? pitcherTotal : hitterTotal;
  const rem = isPitcher ? pitcherRem : hitterRem;
  const cap = isPitcher ? PITCHER_STAT_CAP : HITTER_STAT_CAP;
  const isEstimate = player.fielding === undefined;
  const fielding = player.fielding ?? estimatedFielding(player.id);
  const fieldingId = `fielding-${player.id}`;
  const shouldShowOverCapWarning = !isExistingPlayer && overCap;

  // Shared row renderer for all stat sliders. The only difference between a
  // core-stat row and a stamina row is the `locked` flag: core stats are
  // identity-locked after player creation; stamina (conditioning) stays editable.
  const renderRow = (
    label: string,
    val: number,
    htmlFor: string,
    toPatch: (n: number) => EditorPlayerPatch,
    locked: boolean,
  ) => (
    <StatRow key={`stat-${htmlFor}`} $locked={locked}>
      <StatLabel htmlFor={htmlFor}>{label}</StatLabel>
      <StatInput
        id={htmlFor}
        type="range"
        min={0}
        max={100}
        value={val}
        disabled={locked}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          // Guard in addition to `disabled` — jsdom fires change events on disabled
          // elements via fireEvent, so the explicit check keeps tests meaningful.
          if (!locked) onChange(toPatch(Number(e.target.value)));
        }}
      />
      <StatValue>{val}</StatValue>
    </StatRow>
  );

  const statRow = (
    label: string,
    val: number,
    htmlFor: string,
    toPatch: (n: number) => EditorPlayerPatch,
  ) => renderRow(label, val, htmlFor, toPatch, isExistingPlayer);

  // Stamina is conditioning, not innate talent — editable even after player creation.
  const staminaRow = (
    label: string,
    val: number,
    htmlFor: string,
    toPatch: (n: number) => EditorPlayerPatch,
  ) => renderRow(label, val, htmlFor, toPatch, false);

  return (
    <>
      <StatsGrid>
        {isPitcher ? (
          <>
            {statRow("Velocity", vel, `velocity-${player.id}`, (n) => ({ velocity: n }))}
            {statRow("Control", ctrl, `control-${player.id}`, (n) => ({ control: n }))}
            {statRow("Movement", mov, `movement-${player.id}`, (n) => ({ movement: n }))}
          </>
        ) : (
          <>
            {statRow("Contact", asBatter?.contact ?? 0, `contact-${player.id}`, (n) => ({
              contact: n,
            }))}
            {statRow("Power", asBatter?.power ?? 0, `power-${player.id}`, (n) => ({ power: n }))}
            {statRow("Speed", asBatter?.speed ?? 0, `speed-${player.id}`, (n) => ({ speed: n }))}
          </>
        )}
      </StatsGrid>
      <StatBudgetRow $overCap={shouldShowOverCapWarning}>
        {shouldShowOverCapWarning
          ? `⚠ ${total} / ${cap} — ${Math.abs(rem)} over cap`
          : `Total: ${total} / ${cap}`}
      </StatBudgetRow>
      {isExistingPlayer && (
        <IdentityLockHint>
          Core stats are locked after creation. Stamina and fielding can still be adjusted.
        </IdentityLockHint>
      )}
      <StaminaSectionDivider />
      <StaminaSectionLabel>Durability</StaminaSectionLabel>
      {isPitcher
        ? staminaRow(
            "Stamina",
            asPitcher?.stamina ?? DEFAULT_PITCHING_STAMINA,
            `pitching-stamina-${player.id}`,
            (n) => ({ stamina: n }),
          )
        : staminaRow(
            "Stamina",
            asBatter?.stamina ?? DEFAULT_BATTING_STAMINA,
            `batting-stamina-${player.id}`,
            (n) => ({ stamina: n }),
          )}
      <StaminaSectionDivider />
      <StaminaSectionLabel>In the field</StaminaSectionLabel>
      {renderRow("Fielding", fielding, fieldingId, (n) => ({ fielding: n }), false)}
      <FieldHint>
        {isEstimate
          ? "Estimated for this player. Move the slider to set your own. "
          : "Set by you. "}
        Higher means more range and fewer errors. It doesn&apos;t count toward the cap.
      </FieldHint>
      {!isEstimate && (
        <UseEstimateBtn type="button" onClick={() => onChange({ fielding: undefined })}>
          Use the estimate
        </UseEstimateBtn>
      )}
    </>
  );
};

export default PlayerStatFields;
