import styled from "styled-components";

export const RadioRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.s6};
  flex-wrap: wrap;
`;

export const RadioOption = styled.label`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xs};
  flex: 1 0 auto;
  max-width: 100%;
  overflow-wrap: anywhere;
  &:has(:focus-visible) {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.s6};
  background: ${({ theme }) => theme.colors.bgInputSm};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: pointer;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDialog};

  &:has(:checked) {
    background: ${({ theme }) => theme.colors.bgInput};
    color: ${({ theme }) => theme.colors.accentBright};
    border-color: ${({ theme }) => theme.colors.accentPrimary};
  }
  &:hover {
    border-color: ${({ theme }) => theme.colors.accentBright};
  }
  input[type="radio"] {
    margin: 0;
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    cursor: pointer;
  }
`;
