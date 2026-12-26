import { GoAheadButton, WayOutButton } from "@shared/components/ConfirmWindow/styles";
import { ModalCloseButton } from "@shared/components/ModalShell/styles";
import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

export const Top = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const CloseButton = ModalCloseButton;

export const Text = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const SmallPrint = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.label};
`;

export const PlainButton = styled(WayOutButton)`
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

/** Goes ahead with something that loses nothing, so it isn't red. */
export const FillButton = styled(GoAheadButton)`
  background: ${({ theme }) => theme.colors.accentPrimary};
  border-color: ${({ theme }) => theme.colors.accentPrimary};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  font-weight: 700;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  ${mq.canHover} {
    &:hover:not(:disabled) {
      background: ${({ theme }) => theme.colors.accentBright};
      border-color: ${({ theme }) => theme.colors.accentBright};
    }
  }
`;

export const Teams = styled.ul`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  padding: 0;
  list-style: none;
`;

export const Team = styled.li`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.md} 0;
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
`;

export const Words = styled.div`
  flex: 1 1 160px;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const Name = styled.div`
  font-weight: 700;
`;

export const Needs = styled.div`
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.label};
`;

export const Problem = styled.div.attrs({ role: "alert" })`
  color: ${({ theme }) => theme.colors.textDanger};
  font-size: ${({ theme }) => theme.fontSizes.label};
`;

export const TeamButtons = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

const rowButton = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  text-decoration: none;
`;

export const EditLink = styled(PlainButton).attrs({ as: Link })<{ to: string }>`
  ${rowButton}
`;
