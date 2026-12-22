import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Note = styled.section`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin: ${({ theme }) => theme.spacing.sm} 0;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.xl};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: left;

  p {
    flex: 1;
    margin: 0;
  }
  button {
    flex-shrink: 0;
  }
  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`;
