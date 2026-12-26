import styled from "styled-components";

export const LeagueActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  margin-top: ${({ theme }) => theme.spacing.lg};
`;

export const HubHeading = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-bottom: ${({ theme }) => theme.spacing.lg};
  h1 {
    font-family: ${({ theme }) => theme.fonts.heading};
    text-transform: uppercase;
    font-size: clamp(
      ${({ theme }) => theme.fontSizes.displaySm},
      6vw,
      ${({ theme }) => theme.fontSizes.displayMd}
    );
    color: ${({ theme }) => theme.colors.textDialog};
    margin: 0;
  }
  a {
    flex: none;
    padding-inline: ${({ theme }) => theme.spacing.md};
    font-size: ${({ theme }) => theme.fontSizes.body};
  }
`;

export const SectionActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
  a {
    background: ${({ theme }) => theme.colors.bgInputSm};
    color: ${({ theme }) => theme.colors.textDialog};
    font-size: ${({ theme }) => theme.fontSizes.subLg};
    padding-inline: ${({ theme }) => theme.spacing.md};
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

export const ComingLater = styled.p`
  margin: ${({ theme }) => theme.spacing.lg} 0 0;
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sub};
`;

export const LoadingState = styled.div`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  padding: ${({ theme }) => theme.spacing.xl} 0;
`;
