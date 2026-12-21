/**
 * Size conditions for the broadcast stage.
 *
 * The overlay sits on a stage that may be embedded in the page, fullscreen or in a small
 * window, so it responds to the stage's own size. The viewport helpers in
 * `@shared/utils/mediaQueries` cannot express that.
 */
export const STAGE_CONTAINER = "broadcast-stage";

export const cq = {
  /** Phone portrait and other narrow stages. */
  narrow: `@container ${STAGE_CONTAINER} (max-width: 640px)`,
  /** Everything wider than a phone in portrait. */
  notNarrow: `@container ${STAGE_CONTAINER} (min-width: 641px)`,
  /** Phone landscape and short embedded stages. */
  short: `@container ${STAGE_CONTAINER} (max-height: 430px)`,
  /** Room for runner names, quick selects and full team names. */
  roomy: `@container ${STAGE_CONTAINER} (min-width: 900px) and (min-height: 431px)`,
} as const;
