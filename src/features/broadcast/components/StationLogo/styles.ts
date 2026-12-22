import styled from "styled-components";

import { cq } from "../containerQueries";

/** See-through, and never fading in or out: that would freeze the 3D picture. */
export const Mark = styled.img<{ $cornerFree: boolean }>`
  position: absolute;
  top: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-top));
  right: max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-right));
  height: clamp(28px, 6.5cqh, 64px);
  opacity: 0.65;
  user-select: none;

  ${cq.narrow} {
    height: 30px;
    visibility: ${({ $cornerFree }) => ($cornerFree ? "visible" : "hidden")};
  }
`;
