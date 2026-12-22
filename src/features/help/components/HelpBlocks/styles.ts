import HelpAnchor from "@feat/help/components/HelpAnchor";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const HelpLink = styled(HelpAnchor)`
  display: inline;
  padding: 0;
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textLink};
  font: inherit;
  text-align: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.xxs};
  }
`;

export const HelpList = styled.ul`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  padding-left: ${({ theme }) => theme.spacing.xl};

  > li {
    margin-bottom: ${({ theme }) => theme.spacing.s6};
  }
`;

export const HelpSteps = styled(HelpList).attrs({ as: "ol" })``;

export const Note = styled.p<{ $warn: boolean }>`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.s14};
  border: 1px solid
    ${({ $warn, theme }) => ($warn ? theme.colors.chipWarnBorder : theme.colors.borderCard)};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ $warn, theme }) => ($warn ? theme.colors.chipWarnBg : theme.colors.bgSurface)};

  > strong:first-child {
    color: ${({ $warn, theme }) =>
      $warn ? theme.colors.accentBright : theme.colors.textScoreHeader};
  }
`;

export const Table = styled.table`
  width: 100%;
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  border-collapse: collapse;

  th,
  td {
    padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s10};
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderCard};
    text-align: left;
    vertical-align: top;
  }

  thead th {
    color: ${({ theme }) => theme.colors.textScoreHeader};
    font-size: ${({ theme }) => theme.fontSizes.sub};
    font-weight: 600;
  }

  tbody th {
    min-width: 5.5em;
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 600;
  }
`;

/** Three columns don't fit a phone, so each row becomes a small block there. */
export const WideTable = styled(Table)`
  ${mq.mobile} {
    &,
    tbody,
    tr,
    th,
    td {
      display: block;
    }

    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    tbody tr {
      padding: ${({ theme }) => theme.spacing.s10} 0;
      border-bottom: 1px solid ${({ theme }) => theme.colors.borderCard};
    }

    tbody th,
    tbody td {
      padding: ${({ theme }) => theme.spacing.xxs} 0;
      border-bottom: none;
    }

    tbody td::before {
      content: attr(data-label) ": ";
      color: ${({ theme }) => theme.colors.textScoreHeader};
    }
  }
`;

export const HiddenCaption = styled.caption`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
`;

export const Terms = styled.dl`
  margin: 0;

  dt {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 600;
  }

  dd {
    margin: 0 0 ${({ theme }) => theme.spacing.md};
  }
`;
