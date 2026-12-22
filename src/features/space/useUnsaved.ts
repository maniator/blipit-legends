import * as React from "react";

import { getUnsaved, subscribeToUnsaved, type Unsaved } from "@storage/deviceSpace";

/** What could not be saved because the device is full. Empty when all is well. */
export const useUnsaved = (): readonly Unsaved[] =>
  React.useSyncExternalStore(subscribeToUnsaved, getUnsaved);
