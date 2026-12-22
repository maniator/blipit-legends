import styled from "styled-components";

export const Card = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s5};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textLight};

  p {
    margin: 0 0 ${({ theme }) => theme.spacing.xs};
  }
`;

export const Zone = styled.svg`
  flex: none;
  width: 92px;
  height: 104px;
  background: ${({ theme }) => theme.colors.bgGame};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};

  rect {
    fill: none;
    stroke: ${({ theme }) => theme.colors.textMuted};
    stroke-width: 0.05;
  }
`;

export const Seen = styled.circle`
  fill: none;
  stroke: ${({ theme }) => theme.colors.accentBright};
  stroke-width: 0.07;
  stroke-dasharray: 0.16 0.1;
`;

export const Crossed = styled.circle`
  fill: ${({ theme }) => theme.colors.textPrimary};
`;

export const Quiet = styled.p`
  color: ${({ theme }) => theme.colors.textMuted};
`;
