import { cq } from "@feat/broadcast/components/containerQueries";
import { focusRing, panelSurface, TextButton } from "@feat/broadcast/components/shared.styles";
import styled, { css } from "styled-components";

/** Lets touches through to the camera everywhere but on its own controls. */
export const Layer = styled.div<{ $dim?: boolean }>`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  box-sizing: border-box;
  padding: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top))
    max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right))
    max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-bottom))
    max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-left));
  pointer-events: ${({ $dim }) => ($dim ? "auto" : "none")};
  background: ${({ $dim, theme }) => ($dim ? theme.colors.bgDecisionOverlay : "none")};
`;

export const Tag = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
`;

/** Top right; the score has the other corner. */
export const TopRow = styled.div`
  position: relative;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-self: flex-end;
  gap: ${({ theme }) => theme.spacing.sm};
  pointer-events: auto;

  /* One above the other, or they would cover the score. */
  ${cq.narrow} {
    flex-direction: column-reverse;
    align-items: flex-end;
  }
`;

export const Note = styled.p`
  ${panelSurface}
  position: relative;
  margin: auto 0 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: center;

  &:empty {
    visibility: hidden;
    padding: 0;
    border: 0;
  }
`;

export const Controls = styled.div`
  ${panelSurface}
  position: relative;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  box-sizing: border-box;
  max-width: 100%;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.xl};
  pointer-events: auto;
`;

const field = css`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  cursor: pointer;
`;

export const Zoom = styled.label`
  ${field}
  min-width: 0;

  input {
    flex: 1;
    width: 160px;
    min-width: 48px;
    height: ${({ theme }) => theme.sizes.btnLg};
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    cursor: pointer;
  }
`;

export const ScoreToggle = styled.label`
  ${field}

  input {
    width: 22px;
    height: 22px;
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
  }
`;

export const Shutter = styled(TextButton)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 56px;
  height: 56px;
  padding: 0;
  border-radius: 50%;

  ${cq.squat} {
    width: ${({ theme }) => theme.sizes.btnLg};
    height: ${({ theme }) => theme.sizes.btnLg};
  }
`;

export const Card = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 100%;
  height: 100%;
  min-height: 0;

  ${Note} {
    margin: 0;
  }
`;

export const Preview = styled.img`
  flex: 0 1 auto;
  min-height: 0;
  max-width: 100%;
  object-fit: contain;
  border-radius: ${({ theme }) => theme.radii.md};
`;

export const CardActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  flex-shrink: 0;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const SaveLink = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.colors.accentPrimary};
  border-radius: ${({ theme }) => theme.radii.pill};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  text-decoration: none;
  ${focusRing}
`;
