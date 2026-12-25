import * as React from "react";

import { ICON_SHAPES, type IconName } from "./shapes";
import { Accent, Drawing } from "./styles";

export type { IconName } from "./shapes";

type Props = {
  name: IconName;
  /** Pixels. Left out, the icon is sized to the text beside it. */
  size?: number;
};

/** Hidden from screen readers: the text or the button's label beside it says what it means. */
const Icon: React.FunctionComponent<Props> = ({ name, size }) => {
  const { main, accent } = ICON_SHAPES[name];
  return (
    <Drawing viewBox="0 0 24 24" $size={size} aria-hidden="true" data-icon={name}>
      <path d={main} />
      {accent && <Accent d={accent} />}
    </Drawing>
  );
};

export default Icon;
