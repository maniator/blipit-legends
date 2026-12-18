import { Button, Select } from "@feat/gameplay/components/GameControls/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const FieldViewLayout = styled.section`
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  flex: 1;
`;

export const ViewToolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding-bottom: ${({ theme }) => theme.spacing.xs};
  flex-shrink: 0;
`;

export const ViewSelect = styled(Select)`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  max-width: 100%;
  ${mq.mobile} {
    flex: 1 1 44%;
    min-width: 0;
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const SoundControls = styled.details`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
  & summary {
    box-sizing: border-box;
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: ${({ theme }) => theme.spacing.sm};
    cursor: pointer;
  }
  &[open] {
    flex-basis: 100%;
  }
`;

export const SoundLevel = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  gap: ${({ theme }) => theme.spacing.sm};
  & input {
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    flex: 1;
    max-width: 65%;
  }
`;

export const FullscreenButton = styled(Button)`
  position: absolute;
  right: ${({ theme }) => theme.spacing.sm};
  bottom: ${({ theme }) => theme.spacing.sm};
  z-index: 2;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding-block: ${({ theme }) => theme.spacing.s6};
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const BroadcastViewport = styled.div`
  position: relative;
  overflow: hidden;
  isolation: isolate;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: ${({ theme }) => theme.colors.bgGame};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.lg};
  flex: 1;
  min-height: 0;
  max-height: 68dvh;

  &:fullscreen {
    height: 100dvh;
    max-height: 100dvh;
    width: 100vw;
    border: 0;
    border-radius: 0;
  }

  ${mq.mobile} {
    aspect-ratio: auto;
  }
`;

export const ViewportHost = styled.div`
  position: absolute;
  inset: 0;
  & canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
`;

export const ViewMessage = styled.div`
  padding: ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const LoadingOverlay = styled(ViewMessage)`
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-content: center;
  background: ${({ theme }) => theme.colors.bgGame};
  pointer-events: none;
`;

export const ErrorMessage = styled(ViewMessage)`
  color: ${({ theme }) => theme.colors.textWarnStrong};
`;

export const FieldStatus = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0;
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textMuted};
`;
