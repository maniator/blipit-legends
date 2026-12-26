import styled from "styled-components";

import { cq } from "../containerQueries";

/** Top right, clear of the scorebug; on narrow stages one row further down. */
export const CornerBar = styled.div`
  position: absolute;
  top: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-top));
  right: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-right));
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};

  ${cq.narrow} {
    top: calc(max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top)) + 54px);
    right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  }
`;

/** Two wide buttons would cover the scorebug there, so they get a row above the controls. */
export const Bar = styled(CornerBar)`
  ${cq.narrow} {
    position: static;
    /* No wider than its buttons, so the picture beside them can still be dragged. */
    order: -1;
  }
`;
