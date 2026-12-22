import * as React from "react";

import type { CommentaryStyle } from "@feat/broadcast/booth/types";

import { recordings } from "./index";

/** Whether this broadcast is spoken from recordings, which need no download. Null when off. */
export const useRecordedBooth = (style: CommentaryStyle | null): boolean => {
  const [recorded, setRecorded] = React.useState(() => !!style && recordings().covers(style));
  React.useEffect(() => {
    let live = true;
    if (!style) setRecorded(false);
    else
      void recordings()
        .ready()
        .then(() => live && setRecorded(recordings().covers(style)));
    return () => {
      live = false;
    };
  }, [style]);
  return recorded;
};
