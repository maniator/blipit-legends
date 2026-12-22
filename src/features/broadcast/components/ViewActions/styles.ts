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

  /* Too narrow to sit beside the playback controls: goes to the corner under the scorebug. */
  ${cq.narrow} {
    position: absolute;
    top: calc(max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top)) + 76px);
    right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  }
`;

export const Label = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  white-space: nowrap;
`;

/** Left out on narrow stages, where three labels do not fit side by side. */
export const WideLabel = styled(Label)`
  ${cq.narrow} {
    display: none;
  }
`;
