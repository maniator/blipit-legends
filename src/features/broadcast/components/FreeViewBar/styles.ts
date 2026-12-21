import styled from "styled-components";

import { cq } from "../containerQueries";

/** Top right, clear of the scorebug; on narrow stages one row further down. */
export const Bar = styled.div`
  position: absolute;
  top: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-top));
  right: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-right));
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};

  ${cq.narrow} {
    top: calc(max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top)) + 130px);
    right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  }
`;
