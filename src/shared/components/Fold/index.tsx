import * as React from "react";

import { FoldDetails } from "./styles";

type Props = { label: string; children: React.ReactNode; "data-testid"?: string };

/** Something few people need, closed behind one line of text. */
const Fold: React.FunctionComponent<Props> = ({ label, children, ...rest }) => (
  <FoldDetails {...rest}>
    <summary>{label}</summary>
    {children}
  </FoldDetails>
);

export default Fold;
