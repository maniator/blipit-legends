import { PageContainer } from "@shared/components/PageLayout/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export { BackBtn } from "@shared/components/PageLayout/styles";

export const ScreenContainer = styled(PageContainer).attrs({ as: "main" })``;

export const ScreenHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.md};
  justify-content: space-between;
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
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  line-height: 1.45;
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
`;

export const CreateBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.s6};
  background: ${({ theme }) => theme.colors.accentPrimary};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  border: 1px solid transparent;
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  font-weight: 700;
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: pointer;
  &:hover {
    background: ${({ theme }) => theme.colors.accentBright};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const TeamSearch = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.md};
  align-items: center;
  margin-bottom: ${({ theme }) => theme.spacing.md};
  span {
    color: ${({ theme }) => theme.colors.textMuted};
  }
  input {
    flex: 1;
    min-width: 0;
    background: ${({ theme }) => theme.colors.bgInputSm};
    border: 1px solid ${({ theme }) => theme.colors.borderForm};
    border-radius: ${({ theme }) => theme.radii.lg};
    padding-inline: ${({ theme }) => theme.spacing.md};
    font: inherit;
    color: ${({ theme }) => theme.colors.textDialog};
    min-height: ${({ theme }) => theme.sizes.btnLg};
    &::placeholder {
      color: ${({ theme }) => theme.colors.textMuted};
    }
    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.accentBright};
      outline-offset: 2px;
    }
  }
`;
export const TeamPages = styled.nav`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: ${({ theme }) => theme.spacing.md};
  button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    cursor: pointer;
    background: transparent;
    border: 0;
    color: ${({ theme }) => theme.colors.textLink};
    font: inherit;
    &:disabled {
      color: ${({ theme }) => theme.colors.textHint};
      cursor: default;
    }
    &:hover:enabled {
      text-decoration: underline;
    }
    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    }
  }
`;

export const TeamList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr));
  gap: ${({ theme }) => theme.spacing.s10};
`;

export const TeamListItemCard = styled.li<{ $stripe: string }>`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-left: 4px solid ${({ $stripe }) => $stripe};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => theme.spacing.md};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  ${mq.mobile} {
    flex-wrap: wrap;
    gap: ${({ theme }) => theme.spacing.sm};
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
  overflow-wrap: anywhere;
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
  ${mq.mobile} {
    width: 100%;
    button {
      flex: 1;
      padding-inline: ${({ theme }) => theme.spacing.xs};
      white-space: nowrap;
    }
  }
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
  min-height: ${({ theme }) => theme.sizes.btnLg};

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
  height: ${({ theme }) => theme.sizes.page};
  margin: 0 auto;
  width: 100%;
  padding-bottom: ${({ theme }) => theme.sizes.bottomRoom};
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;

  ${mq.desktop} {
    height: auto;
    min-height: ${({ theme }) => theme.sizes.page};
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
