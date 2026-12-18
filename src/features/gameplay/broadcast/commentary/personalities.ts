/** Fictional billing. A saved alternative takes effect only once all of its
 * files are ready. The short prerecorded fallback uses the original booth. */
export const personalities = {
  classic: { lead: "Grant Ellis", analyst: "Tess Morgan" },
  alternate: { lead: "Miles Reed", analyst: "Dana Brooks" },
} as const;
export type Pairing = keyof typeof personalities;

let active: Pairing = "classic";
export const currentPairing = () => active;
export function setActivePairing(pair: Pairing) {
  active = pair;
}
