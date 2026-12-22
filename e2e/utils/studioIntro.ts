import { STUDIO_INTRO_SEEN_KEY } from "../../src/shared/components/StudioIntro/seen";

/**
 * What a browser remembers once the studio's intro has been shown. Every test starts with this,
 * since the intro would cover its first page. A project or test with a storageState of its own
 * passes what else it stores as `alsoStored`. studio-intro.spec.ts starts without any of it.
 */
export const introSeenAt = (
  origin: string,
  alsoStored: { name: string; value: string }[] = [],
) => ({
  cookies: [],
  origins: [{ origin, localStorage: [{ name: STUDIO_INTRO_SEEN_KEY, value: "1" }, ...alsoStored] }],
});
