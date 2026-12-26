import styled from "styled-components";

export const LeagueActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  margin-top: ${({ theme }) => theme.spacing.lg};
`;

export const SectionActions = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const ActionLink = styled.a`
  display: inline-block;
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.body};
  text-decoration: none;
  padding: ${({ theme }) => theme.spacing.sm} 0;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;

export const SecondaryLink = styled.a`
  overflow-wrap: anywhere;
  display: inline-block;
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.body};
  text-decoration: none;
  padding: ${({ theme }) => theme.spacing.sm} 0;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;

export const PastSeasonsDetails = styled.details`
  margin-top: ${({ theme }) => theme.spacing.md};

  > summary {
    cursor: pointer;
    color: ${({ theme }) => theme.colors.textSecondaryLink};
    font-size: ${({ theme }) => theme.fontSizes.body};
    list-style: none;
    padding: ${({ theme }) => theme.spacing.sm} 0;
    user-select: none;

    &::-webkit-details-marker {
      display: none;
    }

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
      outline-offset: 2px;
      border-radius: ${({ theme }) => theme.radii.sm};
    }
  }
`;

export const SeasonList = styled.ul`
  list-style: none;
  margin: ${({ theme }) => theme.spacing.sm} 0 0;
  padding: 0;
`;

export const SeasonListItem = styled.li`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: ${({ theme }) => theme.spacing.sm} 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};

  &:last-child {
    border-bottom: none;
  }
`;

export const SeasonItemLink = styled.a`
  overflow-wrap: anywhere;
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  text-decoration: none;
  font-size: ${({ theme }) => theme.fontSizes.body};
  flex: 1;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;

export const SeasonItemMeta = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textHint};
  margin-left: ${({ theme }) => theme.spacing.md};
`;

export const PageTitle = styled.h1`
  font-size: ${({ theme }) => theme.fontSizes.h1};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};

  /* The title has room below it already. */
  & + section > h2 {
    margin-top: 0;
  }
`;

/** Takes the focus from the card of a season that was just abandoned. */
export const AbandonedNotice = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  color: ${({ theme }) => theme.colors.textBody};
  overflow-wrap: anywhere;

  &:focus {
    outline: none;
  }
`;

/**
 * Under the buttons that start a league: what leagues don't have yet. Sunken and without a border,
 * so that it doesn't look like one more button.
 */
export const ComingLater = styled.p`
  margin: ${({ theme }) => theme.spacing.lg} 0 0;
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.colors.bgFormAlpha15};
  box-shadow: inset 0 2px 5px ${({ theme }) => theme.colors.bgVoid};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;

export const LoadingState = styled.div`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  padding: ${({ theme }) => theme.spacing.xl} 0;
`;
