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
  /** The smallest phones in portrait. */
  slim: `@container ${STAGE_CONTAINER} (max-width: 360px)`,
  /** Everything wider than a phone in portrait. */
  notNarrow: `@container ${STAGE_CONTAINER} (min-width: 641px)`,
  /** Phone landscape and short embedded stages. */
  short: `@container ${STAGE_CONTAINER} (max-height: 430px)`,
  /** An upright phone in full screen: there is no page around the picture to say more in. */
  tall: `@container ${STAGE_CONTAINER} (max-width: 640px) and (min-height: 540px)`,
  /** An upright phone with the page, and what it has room to say, below the picture. */
  narrowInPage: `@container ${STAGE_CONTAINER} (max-width: 640px) and (max-height: 539px)`,
  /** Small phones in portrait: a manager decision needs nearly all of it. */
  tiny: `@container ${STAGE_CONTAINER} (max-width: 640px) and (max-height: 340px)`,
  /** Any phone-sized stage: narrow, short or both. */
  phone: `@container ${STAGE_CONTAINER} ((max-width: 640px) or (max-height: 430px))`,
  /** Phones held sideways with the browser's own bars showing. */
  squat: `@container ${STAGE_CONTAINER} (max-height: 280px)`,
  /** Small phones held sideways: the controls bar and an open panel use the whole width. */
  smallSideways: `@container ${STAGE_CONTAINER} (min-width: 641px) and (max-width: 740px) and (max-height: 430px)`,
  /** Room for runner names, quick selects and full team names. */
  roomy: `@container ${STAGE_CONTAINER} (min-width: 900px) and (min-height: 431px)`,
  /** Everything else. */
  notRoomy: `@container ${STAGE_CONTAINER} ((max-width: 899px) or (max-height: 430px))`,
} as const;
