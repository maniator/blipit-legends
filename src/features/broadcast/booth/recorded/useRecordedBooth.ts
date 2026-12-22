import * as React from "react";

import type { CommentaryStyle } from "@feat/broadcast/booth/types";

import { recordings } from "./index";

/**
 * Whether this broadcast is spoken from recordings, which need no download. Null until that is
 * known, also after the list could not be fetched, and with the announcers off (no style), when nothing is fetched to find out.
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
        .then(() => {
          const known = recordings().all().length > 0;
          if (live) setRecorded(known ? recordings().covers(style) : null);
        });
    return () => {
      live = false;
    };
  }, [style]);
  return recorded;
};
