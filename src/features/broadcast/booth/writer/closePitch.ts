import type { BoothLine, BoothRequest } from "@feat/broadcast/booth/types";

import type { Booth } from "./context";

/** While the pitch comes in again: what it looked like the first time. */
export const breakdown = (_booth: Booth, _request: BoothRequest): BoothLine[] => [];

/** With the ball standing at the zone: what it was, and what that says about the call. */
export const verdict = (_booth: Booth, _request: BoothRequest): BoothLine[] => [];
