import * as React from "react";

import type { CommentaryStyle } from "@feat/broadcast/booth/types";

import { recordings } from "./index";

/**
 * Whether this broadcast is spoken from recordings, which need no download. Null until that is
 * known, and with the announcers off (no style), when nothing is fetched to find out.
 */
export const useRecordedBooth = (style: CommentaryStyle | null): boolean | null => {
  const [recorded, setRecorded] = React.useState<boolean | null>(() =>
    style && recordings().covers(style) ? true : null,
  );
  React.useEffect(() => {
    let live = true;
    if (!style) setRecorded(null);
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
