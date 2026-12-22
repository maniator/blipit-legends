import { STUDIO_INTRO_SEEN_KEY } from "../../src/shared/components/StudioIntro/seen";

/**
 * What a browser remembers once the studio's intro has been shown. Every test starts with this,
 * since the intro would cover its first page. studio-intro.spec.ts starts without it.
 */
export const introSeenAt = (origin: string) => ({
  cookies: [],
  origins: [{ origin, localStorage: [{ name: STUDIO_INTRO_SEEN_KEY, value: "1" }] }],
});
