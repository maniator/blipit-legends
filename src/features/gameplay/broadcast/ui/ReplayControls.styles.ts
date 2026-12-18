import styled from "styled-components";

export const ReplayBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  grid-row: 3;
  gap: ${({ theme }) => theme.spacing.s6};
  padding: ${({ theme }) => theme.spacing.s6};
  background: ${({ theme }) => theme.colors.navGroupBg};

  & button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    min-width: ${({ theme }) => theme.sizes.btnLg};
    padding-inline: ${({ theme }) => theme.spacing.sm};
  }
  & [aria-pressed="true"] {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
  }
`;

export const ReplayMarker = styled.strong`
  font-size: ${({ theme }) => theme.fontSizes.base};
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.accentBright};
`;

export const Scrubber = styled.input`
  flex: 1;
  min-width: 100px;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  accent-color: ${({ theme }) => theme.colors.accentPrimary};
`;
