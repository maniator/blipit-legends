import * as React from "react";

/** Opens the notice of a new version again. Null while no update that was put off is waiting. */
export const OpenUpdateNotice = React.createContext<(() => void) | null>(null);
