import type { OrganPiece } from "@blipit/scene3d/timeline/types";

import type { Tune } from "../score";

type Draft = Omit<Tune, "piece" | "source"> & { source?: string };

/** Tunes for one situation; anything without a source is an original written for this game. */
export const tunesFor = (piece: OrganPiece, drafts: readonly Draft[]): readonly Tune[] =>
  drafts.map((draft) => ({ source: "Original", ...draft, piece }));
