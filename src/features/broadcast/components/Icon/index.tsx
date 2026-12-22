import * as React from "react";

import SharedIcon, { type IconName } from "@shared/components/Icon";

export type { IconName } from "@shared/components/Icon";

const Icon: React.FunctionComponent<{ name: IconName }> = ({ name }) => (
  <SharedIcon name={name} size={22} />
);

export default Icon;
