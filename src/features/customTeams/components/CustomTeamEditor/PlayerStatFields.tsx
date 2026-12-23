import * as React from "react";

import {
  DEFAULT_BATTING_STAMINA,
  DEFAULT_PITCHING_STAMINA,
} from "@feat/customTeams/storage/customTeamSanitizers";
import Icon from "@shared/components/Icon";
import { estimatedFielding } from "@shared/utils/fielding";

import type { EditorPlayer, EditorPlayerPatch } from "./editorState";
import { hitterBudgetOf } from "./editorState";
import {
  HITTER_STAT_CAP,
  hitterStatTotal,
  maxFielding,
  PITCHER_STAT_CAP,
  pitcherRemaining,
  pitcherStatTotal,
} from "./statBudget";
import {
  FieldHint,
  IdentityLockHint,
  LockedBar,
  StaminaSectionDivider,
  StaminaSectionLabel,
  StatBudgetRow,
  StatInput,
  StatLabel,
  StatRow,
  StatsGrid,
  StatValue,
} from "./styles";

type Props = {
  player: EditorPlayer;
  /** Main ratings can't change after a player is saved, so they show as plain bars. */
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
  const pitcherOverCap = pitcherRemaining(vel, ctrl, mov) < 0;

  const hitter = asBatter && hitterBudgetOf(asBatter);

  const overCap = hitter ? hitter.overCap : pitcherOverCap;
  const total = hitter ? hitterStatTotal(hitter.stats) : pitcherTotal;
  const cap = isPitcher ? PITCHER_STAT_CAP : HITTER_STAT_CAP;
  const isEstimate = player.fielding === undefined;
  const fielding = player.fielding ?? estimatedFielding(player.id);
  const fieldingId = `fielding-${player.id}`;
  // Locked stats can't be fixed here, but a glove raised too far can.
  const canFix = !isExistingPlayer || (hitter !== null && hitter.stats.fielding > hitter.given);
  const shouldShowOverCapWarning = canFix && overCap;
  const keepsGivenGlove = hitter !== null && !overCap && total > cap;
  const fieldingLimit = hitter && maxFielding(hitter.stats, hitter.given);
  const glovePoints =
    hitter && hitterStatTotal(hitter.stats) - hitterStatTotal({ ...hitter.stats, fielding: 0 });
  const losesGivenGlove =
    hitter !== null &&
    fieldingLimit === hitter.given &&
    hitter.stats.fielding < hitter.given &&
    hitterStatTotal({ ...hitter.stats, fielding: hitter.given }) > cap;
  const totalId = `stat-total-${player.id}`;

  // Shared row renderer for all stat sliders. The only difference between a
  // core-stat row and a stamina row is the `locked` flag: core stats are
  // identity-locked after player creation; stamina (conditioning) stays editable.
  const renderRow = (
    label: string,
    val: number,
    htmlFor: string,
    toPatch: (n: number) => EditorPlayerPatch,
    locked: boolean,
  ) =>
    locked ? (
      <StatRow key={`stat-${htmlFor}`} data-testid={`locked-${label.toLowerCase()}`}>
        <StatLabel as="span">{label}</StatLabel>
        <LockedBar aria-hidden="true" $value={val} />
        <StatValue>{val}</StatValue>
      </StatRow>
    ) : (
      <StatRow key={`stat-${htmlFor}`}>
        <StatLabel htmlFor={htmlFor}>{label}</StatLabel>
        <StatInput
          id={htmlFor}
          type="range"
          min={0}
          max={100}
          value={val}
          aria-describedby={htmlFor === fieldingId && !isPitcher ? totalId : undefined}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            onChange(toPatch(Number(e.target.value)))
          }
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

  const fieldingRow = renderRow("Fielding", fielding, fieldingId, (n) => ({ fielding: n }), false);
  const fieldingHint = (
    <FieldHint>
      {isEstimate && "Fielding is estimated for this player. Move the slider to change it. "}
      {isPitcher ? "Fielding doesn't count toward the total. " : "2 points of fielding use 1. "}
      It matters most at shortstop, third and second, and not at all for a DH.
      {losesGivenGlove &&
        ` They started with ${hitter.given}. Once you save a lower number, you can't go back to it.`}
    </FieldHint>
  );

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
            {fieldingRow}
          </>
        )}
      </StatsGrid>
      <StatBudgetRow id={totalId} aria-live="polite" $overCap={shouldShowOverCapWarning}>
        {shouldShowOverCapWarning && <Icon name="warning" />}
        {shouldShowOverCapWarning
          ? ` ${total} / ${cap} — ${total - cap} over cap`
          : glovePoints === null
            ? `Total: ${total} / ${cap}`
            : `Total: ${total - glovePoints} + ${glovePoints} for fielding = ${total} / ${cap}`}
        {shouldShowOverCapWarning &&
          fieldingLimit !== null &&
          `. Fielding can go up to ${fieldingLimit}.`}
        {keepsGivenGlove && ". That's allowed, because they came with this fielding."}
      </StatBudgetRow>
      <IdentityLockHint>
        {isExistingPlayer
          ? "Main ratings are locked. Stamina and fielding can still change."
          : "Once you save the team, main ratings are locked. Stamina and fielding can still change."}
      </IdentityLockHint>
      {!isPitcher && fieldingHint}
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
      {isPitcher && (
        <>
          <StaminaSectionDivider />
          <StaminaSectionLabel>In the field</StaminaSectionLabel>
          {fieldingRow}
          {fieldingHint}
        </>
      )}
      <FieldHint>
        <a href="/help/teams/#what-each-stat-does" target="_blank" rel="noreferrer">
          What each stat does (new tab)
        </a>
      </FieldHint>
    </>
  );
};

export default PlayerStatFields;
