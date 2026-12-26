import * as React from "react";

import { appLog } from "@shared/utils/logger";

type LogoArt = typeof import("../art");

let loadedArt: LogoArt | null = null;

/** The drawings, which load on first use because most screens don't need them. Null until then. */
export const useLogoArt = (): LogoArt | null => {
  const [art, setArt] = React.useState(loadedArt);
  React.useEffect(() => {
    if (art) return;
    let wanted = true;
    import("../art")
      .then((loaded) => {
        loadedArt = loaded;
        if (wanted) setArt(loaded);
      })
      .catch((error: unknown) => appLog.warn("[teamLogos] Could not load the drawings:", error));
    return () => {
      wanted = false;
    };
  }, [art]);
  return art;
};
