import styled from "styled-components";

import { cq } from "../containerQueries";
import { Bar as CornerBar } from "../FreeViewBar/styles";

export const Bar = styled(CornerBar)<{ $hidden: boolean }>`
  flex-wrap: wrap;
  justify-content: flex-end;
  pointer-events: ${({ $hidden }) => ($hidden ? "none" : "auto")};
  /* At once: fading opacity over the 3D picture freezes it (see GraphicCard/styles.ts). */
  opacity: ${({ $hidden }) => ($hidden ? 0 : 1)};

  &:has(:focus-visible) {
    opacity: 1;
  }
  ${cq.narrow} {
    margin-top: ${({ theme }) => theme.spacing.md};

    button {
      padding: 0 ${({ theme }) => theme.spacing.md};
    }
  }
`;
