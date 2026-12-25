import styled from "styled-components";

import { panelSurface } from "../shared.styles";

/** Whose eyes these are, on a line of its own above the buttons. */
export const Who = styled.span`
  flex-basis: 100%;
  text-align: right;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
`;

/** Why the view does not turn. Takes no room while it has nothing to say. */
export const Told = styled.div`
  display: flex;
  flex-basis: 100%;
  justify-content: flex-end;

  &:empty {
    position: absolute;
  }
  span {
    ${panelSurface}
    max-width: 30ch;
    padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
    border-radius: ${({ theme }) => theme.radii.md};
    font-size: ${({ theme }) => theme.fontSizes.md};
  }
`;
