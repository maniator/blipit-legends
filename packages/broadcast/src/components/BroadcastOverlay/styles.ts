import styled from "styled-components";

import { cq, STAGE_CONTAINER } from "../containerQueries";
import { focusRing, panelSurface } from "../shared.styles";

/** Covers the stage without taking its pointer events, so the camera stays draggable. */
export const Stage = styled.div`
  position: absolute;
  inset: 0;
  container: ${STAGE_CONTAINER} / size;
  pointer-events: none;
  font-family: ${({ theme }) => theme.fonts.sans};
  color: ${({ theme }) => theme.colors.textPrimary};
  text-align: left;
`;

export const Frame = styled.div<{ $busy: boolean }>`
  display: grid;
  grid-template:
    "bug side" auto
    "lower side" minmax(0, 1fr)
    "caption caption" auto
    "transport transport" auto / minmax(0, 1fr) auto;
  gap: ${({ theme }) => theme.spacing.sm};
  height: 100%;
  box-sizing: border-box;
  padding: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-top))
    max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-right))
    max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-bottom))
    max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-left));

  /* Too short to stack: an open panel gets the full height, and the controls make room. */
  ${cq.short} {
    grid-template:
      "bug side" auto
      "lower side" minmax(0, 1fr)
      "caption ${({ $busy }) => ($busy ? "side" : "caption")}" auto
      "transport ${({ $busy }) => ($busy ? "side" : "transport")}" auto / minmax(0, 1fr) auto;

    [data-testid="broadcast-transport"] span,
    [data-testid="broadcast-view-actions"] span {
      ${({ $busy }) => $busy && "display: none;"}
    }
  }
  ${cq.squat} {
    gap: ${({ theme }) => theme.spacing.xs};
    padding-top: max(${({ theme }) => theme.spacing.s6}, env(safe-area-inset-top));
    padding-bottom: max(${({ theme }) => theme.spacing.s6}, env(safe-area-inset-bottom));
  }
  ${cq.phone} {
    [data-testid="bug-pitch"] {
      ${({ $busy }) => $busy && "display: none;"}
    }
  }
  ${cq.narrow} {
    grid-template:
      "bug" auto
      "lower" minmax(0, 1fr)
      "caption" auto
      "transport" auto / minmax(0, 1fr);
    padding: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top))
      max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right))
      max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-bottom))
      max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-left));
  }
`;

export const BugSlot = styled.div`
  grid-area: bug;
  min-width: 0;
`;

/** Says that this already happened. */
export const ReplayTag = styled.div`
  ${panelSurface}
  width: fit-content;
  margin-top: ${({ theme }) => theme.spacing.xs};
  padding: 2px ${({ theme }) => theme.spacing.sm};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

export const SpaceTag = styled.button`
  ${panelSurface}
  ${focusRing}
  width: fit-content;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  margin-top: ${({ theme }) => theme.spacing.xs};
  padding: 0 ${({ theme }) => theme.spacing.md};
  border-color: ${({ theme }) => theme.colors.borderDanger};
  border-radius: ${({ theme }) => theme.radii.md};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 700;
  pointer-events: auto;
  cursor: pointer;
`;

/** Cards run along the bottom of the picture, in the controls' place while those are away. */
export const LowerSlot = styled.div<{ $covered: boolean; $clear: boolean }>`
  grid-area: ${({ $clear }) => ($clear ? "lower / lower / transport / lower" : "lower")};
  display: flex;
  align-items: flex-end;
  min-width: 0;
  min-height: 0;

  ${cq.narrow} {
    visibility: ${({ $covered }) => ($covered ? "hidden" : "visible")};
  }
`;

/**
 * The corner away from the cards and the scorebug: bottom right, like the cards in the controls'
 * place while those are away. On an upright phone the cards take the whole width, so it is below
 * the scorebug there.
 */
export const PromoSlot = styled.div<{ $clear: boolean }>`
  grid-row: lower / ${({ $clear }) => ($clear ? "transport" : "lower")};
  grid-column: 1 / -1;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  min-width: 0;
  min-height: 0;

  ${cq.narrow} {
    align-items: flex-start;
  }
`;

export const FinalSlot = styled.div`
  grid-area: lower / bug / lower / side;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;

  /* Beside the scorebug instead of below it. */
  ${cq.short} {
    grid-area: bug / bug / lower / side;
    justify-content: flex-end;
    padding-left: 192px;
  }
  ${cq.narrow} {
    grid-area: lower;
    padding-left: 0;
  }
`;

export const SideSlot = styled.div<{ $tall: boolean }>`
  grid-area: side;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 380px;
  max-width: 48cqw;
  min-height: 0;

  &:empty {
    display: none;
  }
  ${cq.short} {
    max-width: 44cqw;
  }
  /* An open panel takes the controls' place too: a phone has little enough room for it. */
  ${cq.narrow} {
    grid-area: ${({ $tall }) => ($tall ? "lower / 1 / transport / 1" : "lower")};
    width: 100%;
    max-width: none;
  }
`;

/**
 * On small stages a new decision takes the whole slot, and the panel returns afterwards. Opening
 * the panel while the decision waits puts it in front instead.
 */
export const Panel = styled.section<{ $yields: boolean; $low: boolean }>`
  ${panelSurface}
  pointer-events: auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.xl};

  /* Whoever picks a seat needs to see the view from it above the panel. */
  ${cq.narrow} {
    max-height: ${({ $low }) => ($low ? "56cqh" : "none")};
  }
  ${cq.phone} {
    display: ${({ $yields }) => ($yields ? "none" : "block")};
  }
`;

export const PanelHeader = styled.header`
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: ${({ theme }) => theme.colors.bgSurface};
  margin: 0 -${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.xs} 0
    ${({ theme }) => theme.spacing.md};

  h2 {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  }
`;

export const Caption = styled.p<{ $covered?: boolean }>`
  ${panelSurface}
  grid-area: caption;
  justify-self: center;
  max-width: 60ch;
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.display};
  line-height: 1.35;

  strong {
    margin-right: ${({ theme }) => theme.spacing.s6};
    color: ${({ theme }) => theme.colors.textScoreHeader};
  }
  /* The open panel lies over this row. */
  ${cq.narrow} {
    visibility: ${({ $covered }) => ($covered ? "hidden" : "visible")};
  }
`;

/** Steps aside when nobody is using it, but stays reachable by touch, pointer and keyboard. */
export const TransportSlot = styled.div<{
  $idle: boolean;
  $deciding: boolean;
  $covered: boolean;
}>`
  grid-area: transport;
  display: flex;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;
  opacity: ${({ $idle }) => ($idle ? 0 : 1)};
  /* At once: fading opacity over the 3D picture freezes it (see GraphicCard/styles.ts). */

  && > * {
    pointer-events: ${({ $idle }) => ($idle ? "none" : "auto")};
  }
  &:has(:focus-visible) {
    opacity: 1;
  }
  ${cq.narrow} {
    flex-wrap: wrap;
    visibility: ${({ $covered }) => ($covered ? "hidden" : "visible")};
  }
  ${cq.tiny} {
    display: ${({ $deciding }) => ($deciding ? "none" : "flex")};
  }
`;
