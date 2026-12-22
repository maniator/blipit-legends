import styled from "styled-components";

import { cq } from "../containerQueries";

/** Top right, opposite the scorebug; on narrow stages a row of its own above the controls. */
export const Bar = styled.div`
  position: absolute;
  top: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-top));
  right: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-right));
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};

  ${cq.narrow} {
    position: static;
    /* No wider than its buttons, so the picture beside them can still be dragged. */
    order: -1;
  }
`;
