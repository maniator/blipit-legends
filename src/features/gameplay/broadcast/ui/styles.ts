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
  position: relative;
  /* The panel opens toward the start of the row, even when the lighting
     selector has pushed its toggle onto a line by itself. */
  margin-inline-start: auto;
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
  & summary {
    box-sizing: border-box;
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: ${({ theme }) => theme.spacing.sm};
    cursor: pointer;
  }
`;

export const SoundPanel = styled.div`
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 5;
  width: min(336px, 77vw);
  max-height: 42dvh;
  ${mq.mobile} {
    width: min(286px, calc(100vw - 32px));
    max-height: calc(100dvh - 64px);
  }
  overflow-y: auto;
  padding: ${({ theme }) => theme.spacing.sm};
  background: ${({ theme }) => theme.colors.bgDropdown};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

export const SoundLevel = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  gap: ${({ theme }) => theme.spacing.sm};
  & input,
  & select {
    min-width: 0;
  }
  & input {
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    flex: 1;
    max-width: 65%;
    ${mq.mobile} {
      min-height: ${({ theme }) => theme.sizes.btnLg};
      margin-block: 0;
    }
  }
`;

// The host stays in the fullscreen subtree. Only its visible panel takes
// pointer input, leaving the rest of the field available to the camera.
export const ManagerHost = styled.div`
  position: absolute;
  grid-row: 2;
  inset: 0;
  /* Keep the transport and fullscreen row reachable below a scrollable decision. */
  bottom: calc(
    max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-bottom)) +
      ${({ theme }) => theme.sizes.btnLg}
  );
  pointer-events: none;
  z-index: 3;
  padding: ${({ theme }) => theme.spacing.sm};
  &:empty {
    display: none;
  }
  > * {
    pointer-events: auto;
    max-height: 100%;
    margin: 0;
    max-width: min(100%, 32rem);
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y;
  }
`;

export const FullscreenActions = styled.div`
  position: absolute;
  grid-row: 2 / 3;
  right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  bottom: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-bottom));
  z-index: 2;
  &,
  & > div {
    display: flex;
    gap: ${({ theme }) => theme.spacing.s6};
  }
  & > div:empty {
    display: none;
  }
  & > div button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    min-width: ${({ theme }) => theme.sizes.btnLg};
    background: ${({ theme }) => theme.colors.navGroupBg};
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

export const FullscreenButton = styled(Button)`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding-block: ${({ theme }) => theme.spacing.s6};
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const SkipPlayButton = styled(FullscreenButton)`
  position: absolute;
  grid-row: 2 / 3;
  z-index: 2;
  bottom: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-bottom));
  left: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-left));
`;

export const BroadcastViewport = styled.div`
  position: relative;
  /* A stable rail for the scoreboard keeps every camera's frame unobstructed. */
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  isolation: isolate;
  width: 100%;
  background: ${({ theme }) => theme.colors.bgGame};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.lg};
  flex-shrink: 0;

  &:fullscreen {
    height: 100dvh;
    width: 100vw;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
      env(safe-area-inset-left);
    border: 0;
    border-radius: 0;
  }
`;

export const ViewportHost = styled.div<{ $floating?: boolean }>`
  position: relative;
  grid-row: 2;
  width: 100%;
  aspect-ratio: 16 / 10;
  max-height: 68dvh;
  ${mq.mobile} {
    ${({ $floating }) => !$floating && "aspect-ratio: 4 / 3; min-height: min(300px, 68dvh);"}
  }
  ${({ $floating }) => $floating && "aspect-ratio: 16 / 9; min-height: 0; max-height: none;"}
  ${BroadcastViewport}:fullscreen & {
    aspect-ratio: auto;
    min-height: 0;
    max-height: none;
    height: 100%;
  }
  & canvas {
    position: absolute;
    inset: 0;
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
