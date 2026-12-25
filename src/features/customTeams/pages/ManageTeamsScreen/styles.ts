import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export { BackBtn } from "@shared/components/PageLayout/styles";

export const ScreenContainer = styled.main`
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  padding: ${({ theme }) => theme.spacing.xxl};
  padding-bottom: calc(
    ${({ theme }) => theme.spacing.xxl} + ${({ theme }) => theme.sizes.bottomRoom}
  );
  gap: 0;
  max-width: 680px;
  margin: 0 auto;
  width: 100%;

  ${mq.mobile} {
    padding: ${({ theme }) => theme.spacing.lg};
    padding-bottom: calc(
      ${({ theme }) => theme.spacing.lg} + ${({ theme }) => theme.sizes.bottomRoom}
    );
    /* On mobile body has overflow:hidden (game styles). Provide own scroll. */
    height: 100dvh;
    scroll-padding-bottom: ${({ theme }) => theme.sizes.bottomRoom};
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
`;

export const ScreenHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.xxl};
`;

export const ScreenTitle = styled.h1`
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.h1};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.xxl};
  }

  &:focus {
    outline: none;
  }
`;

export const InfoBanner = styled.p`
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.s14};
  font-size: ${({ theme }) => theme.fontSizes.base};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
`;

export const CreateBtn = styled.button`
  background: ${({ theme }) => theme.colors.btnPrimaryBg};
  color: ${({ theme }) => theme.colors.accentPrimary};
  border: 1px solid ${({ theme }) => theme.colors.borderAccent};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  align-self: center;
  width: min(100%, 340px);
  margin-top: ${({ theme }) => theme.spacing.sm};
  margin-bottom: ${({ theme }) => theme.spacing.xl};

  &:hover {
    background: ${({ theme }) => theme.colors.btnPrimaryBgHover};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const TeamList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.s10};
`;

export const TeamListItemCard = styled.li`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.card};
  padding: ${({ theme }) => theme.spacing.s14} ${({ theme }) => theme.spacing.lg};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};

  ${mq.mobile} {
    flex-wrap: wrap;
  }
`;

export const TeamInfo = styled.div`
  flex: 1;
  min-width: 0;

  /* The buttons need a phone's full width, so the logo and name get a line of their own. */
  ${mq.mobile} {
    flex-basis: calc(100% - 60px);
  }
`;

export const TeamName = styled.div`
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  font-weight: 600;
`;

export const TeamMeta = styled.div`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.label};
  margin-top: ${({ theme }) => theme.spacing.xxs};
`;

export const DraftNote = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.textWarn};
  font-size: ${({ theme }) => theme.fontSizes.label};
`;

/** What a team is short of, and the button that brings it in. Wraps on a phone. */
export const ShortRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.s6};
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.label};
`;

export const TeamActions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-shrink: 0;
`;

export const ActionBtn = styled.button<{ $danger?: boolean }>`
  background: transparent;
  color: ${({ $danger, theme }) =>
    $danger ? theme.colors.dangerText : theme.colors.textSecondaryLink};
  border: 1px solid
    ${({ $danger, theme }) => ($danger ? theme.colors.borderDanger : theme.colors.borderForm)};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.label};
  font-family: inherit;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.inputMd};

  &:hover {
    background: ${({ $danger, theme }) =>
      $danger ? theme.colors.dangerHoverBg : theme.colors.bgSurface};
    border-color: ${({ $danger, theme }) =>
      $danger ? theme.colors.dangerHoverBorder : theme.colors.textSecondaryLink};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const EmptyState = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  text-align: center;
  margin: ${({ theme }) => theme.spacing.s40} 0;
`;

/** Wrapper for the inline editor view — provides its own scroll on mobile. */
/** Up to a tablet, the editor is exactly as high as what the bars leave of the screen. */
export const EditorShell = styled.main`
  display: flex;
  flex-direction: column;
  max-width: 1240px;
  height: 100dvh;
  margin: 0 auto;
  width: 100%;
  padding-bottom: calc(
    ${({ theme }) => theme.sizes.volumeBar} + var(--update-notice-height, 0px) +
      env(safe-area-inset-bottom, 0px)
  );
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;

  ${mq.desktop} {
    height: auto;
    min-height: 100dvh;
    padding-bottom: ${({ theme }) => theme.sizes.bottomRoom};
    overflow: visible;
  }
`;

export const EditorShellHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.xxl} 0;

  ${mq.mobile} {
    padding: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.lg} 0;
  }
`;

export const EditorLoading = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  padding: ${({ theme }) => theme.spacing.xxl};
`;

export const NotFoundMsg = styled.p`
  color: ${({ theme }) => theme.colors.textWarnStrong};
  font-size: ${({ theme }) => theme.fontSizes.body};
  padding: ${({ theme }) => theme.spacing.xxl};
`;

export const TeamListLink = styled.button`
  background: transparent;
  color: ${({ theme }) => theme.colors.textHint};
  border: none;
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-family: inherit;
  cursor: pointer;
  padding: 0;
  text-decoration: underline;

  &:hover {
    color: ${({ theme }) => theme.colors.textLink};
  }
`;

export const SuccessMessage = styled.p`
  color: ${({ theme }) => theme.colors.accentPrimary};
  background: ${({ theme }) => theme.colors.bgSuccess};
  border: 1px solid ${({ theme }) => theme.colors.borderAccent};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.s14};
  font-size: ${({ theme }) => theme.fontSizes.base};
  margin-top: ${({ theme }) => theme.spacing.sm};
`;

/** Under the message about a saved team. */
export const PlayRow = styled.div`
  margin: ${({ theme }) => theme.spacing.sm} 0 ${({ theme }) => theme.spacing.md};
`;

export const ManageTeamsActionBtn = styled.button`
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s14};
  font-size: ${({ theme }) => theme.fontSizes.label};
  font-family: inherit;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnMd};

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const ErrorMessage = styled.p`
  color: ${({ theme }) => theme.colors.textWarnStrong};
  font-size: ${({ theme }) => theme.fontSizes.base};
  margin-top: ${({ theme }) => theme.spacing.sm};
`;
