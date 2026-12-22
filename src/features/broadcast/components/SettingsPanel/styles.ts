import styled from "styled-components";

export const Group = styled.fieldset`
  margin: 0;
  padding: ${({ theme }) => theme.spacing.sm} 0;
  border: 0;
  min-width: 0;

  & + & {
    border-top: 1px solid ${({ theme }) => theme.colors.borderPanel};
  }
`;

export const GroupTitle = styled.legend`
  float: left;
  width: 100%;
  padding: 0;
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;

  & + * {
    clear: both;
  }
`;

export const Field = styled.label`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnXl};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

export const Check = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;

  input {
    width: 22px;
    height: 22px;
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
  }
`;

export const Channel = styled.div`
  display: grid;
  grid-template-columns: 7.5em minmax(0, 1fr) auto;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.md};

  input {
    width: 100%;
    height: ${({ theme }) => theme.sizes.btnLg};
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    cursor: pointer;
  }
`;

export const Keys = styled.dl`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.lg};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};

  div {
    display: flex;
    gap: ${({ theme }) => theme.spacing.s6};
  }
  dt {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 700;
  }
  dd {
    margin: 0;
  }
`;
