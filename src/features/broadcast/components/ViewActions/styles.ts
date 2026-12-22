import styled from "styled-components";

import { cq } from "../containerQueries";
import { panelSurface } from "../shared.styles";

export const Actions = styled.div`
  ${panelSurface}
  pointer-events: auto;
  display: flex;
  border-radius: ${({ theme }) => theme.radii.lg};

  button {
    gap: ${({ theme }) => theme.spacing.xs};
    padding: 0 ${({ theme }) => theme.spacing.sm};
  }

  /* Too narrow to sit beside the playback controls: goes to the corner opposite the scorebug. */
  ${cq.narrow} {
    position: absolute;
    top: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top));
    right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  }
  /* The scorebug leaves room for one button here, so they go one below the other. */
  ${cq.slim} {
    flex-direction: column;
  }
`;

export const Label = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  white-space: nowrap;

  /* The scorebug needs the room; the name stays for screen readers. */
  ${cq.narrow} {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
`;
