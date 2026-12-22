import * as React from "react";

import { getUnsaved, isDeviceFull, subscribeToUnsaved, type Unsaved } from "@storage/deviceSpace";

/** What could not be saved because the device is full. Empty when all is well. */
export const useUnsaved = (): readonly Unsaved[] =>
  React.useSyncExternalStore(subscribeToUnsaved, getUnsaved);

/** Whether the device had no space for the last thing that BlipIt wrote. */
export const useDeviceFull = (): boolean =>
  React.useSyncExternalStore(subscribeToUnsaved, isDeviceFull);
