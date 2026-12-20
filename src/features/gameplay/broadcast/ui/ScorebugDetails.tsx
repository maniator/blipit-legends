import * as React from "react";

import type { BroadcastGraphic } from "@feat/gameplay/broadcast/model/graphics";
import styled from "styled-components";

const Toggle = styled.button`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  width: ${({ theme }) => theme.sizes.btnLg};
  border: none;
  border-inline-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  padding: 0;
  background: ${({ theme }) => theme.colors.bgInputSm};
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }
`;

const Panel = styled.section`
  position: absolute;
  /* Only the open panel covers Manage. A closed scoreboard must stay
     behind the fullscreen Decision Tuning dialog and its Close button. */
  z-index: 4;
  inset: 100% 0 auto;
  max-height: min(42dvh, 210px);
  overflow: auto;
  overflow-wrap: anywhere;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-block: 1px solid ${({ theme }) => theme.colors.borderForm};
  padding: ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.base};
  line-height: 1.5;
  box-shadow: 0 2px 10px ${({ theme }) => theme.colors.shadowDark};
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }
  strong {
    color: ${({ theme }) => theme.colors.textScoreHeader};
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
`;

interface DetailsProps {
  teams: string[];
  pitcher?: string;
  batter?: string;
  runners: { base: number; name?: string; label: string }[];
  graphic?: BroadcastGraphic;
}

/** Supplemental information can expand over the picture on request. Keeping
 * it out of flow avoids a WebGL resize or camera jump when reading names. */
export default function ScorebugDetails({
  teams,
  batter,
  pitcher,
  runners,
  graphic,
}: DetailsProps) {
  const [expanded, setExpanded] = React.useState(false);
  const toggle = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  return (
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !expanded) return;
        event.stopPropagation();
        setExpanded(false);
        toggle.current?.focus();
      }}
    >
      <Toggle
        ref={toggle}
        type="button"
        aria-label="Scoreboard details"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? "Close" : "Info"}
      </Toggle>
      {expanded && (
        <Panel id={id} data-scoreboard-details="" aria-label="Scoreboard details" tabIndex={0}>
          <div>
            <strong>Away</strong> <span>{teams[0]}</span>
          </div>
          <div>
            <strong>Home</strong> <span>{teams[1]}</span>
          </div>
          {pitcher && (
            <div>
              <strong>Pitcher</strong> <span>{pitcher}</span>
            </div>
          )}
          {batter && (
            <div>
              <strong>{graphic?.nextBatter ? "Next batter" : "Batter"}</strong>{" "}
              <span>{batter}</span>
            </div>
          )}
          {runners.length > 0 && (
            <ul aria-label="Baserunners">
              {runners.map(({ base, name, label }) => (
                <li key={base} aria-label={label}>
                  <strong>{base}B</strong> <span title={name}>{name}</span>
                </li>
              ))}
            </ul>
          )}
          {graphic && (
            <div>
              <strong>{graphic.label}</strong> {graphic.title} {graphic.detail}
              {graphic.summary && <div>{graphic.summary}</div>}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
