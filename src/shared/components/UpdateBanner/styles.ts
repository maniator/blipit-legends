import { FixedBottomBanner } from "@shared/components/FixedBottomBanner/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Banner = styled(FixedBottomBanner)`
  z-index: 9998;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};

  ${mq.mobile} {
    flex-direction: column;
    align-items: flex-start;
    gap: ${({ theme }) => theme.spacing.sm};
  }
`;

export const Message = styled.div`
  margin: 0;
  flex: 1;
  line-height: 1.4;
`;

export const News = styled.ul`
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
  padding-left: ${({ theme }) => theme.spacing.lg};
`;

export const Actions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  align-items: center;
  flex-shrink: 0;
`;

export const ReloadButton = styled.button`
  background: ${({ theme }) => theme.colors.btnActionBg};
  border: none;
  color: ${({ theme }) => theme.colors.bgVoid};
  cursor: pointer;
  padding: ${({ theme }) => theme.spacing.s5} ${({ theme }) => theme.spacing.s14};
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-family: inherit;
  font-weight: bold;
  min-height: ${({ theme }) => theme.sizes.inputMd};

  &:hover {
    background: ${({ theme }) => theme.colors.btnActionBgHover};
  }
`;

export const DismissButton = styled.button`
  background: none;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textBody};
  cursor: pointer;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s10};
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-family: inherit;
  min-height: ${({ theme }) => theme.sizes.inputMd};

  &:hover {
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;
