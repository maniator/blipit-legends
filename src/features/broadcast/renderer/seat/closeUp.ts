/** How much closer a viewer in the stands can look: leaning in a little, then with binoculars. */

/** As much as leaning forward and squinting would do. */
const LEAN = 1.4;
/** What a pair of ordinary binoculars does: at first, and with every last bit of patience. */
const GLASSES = { from: 2.8, to: 8 };
/** How far past leaning a viewer has to ask before they are raised as far as they go. */
const ASK = 4;

export interface CloseUp {
  /** What the viewer asked for with fingers, wheel or keys: 1 is their bare eyes. */
  asked: number;
}

export const usesGlasses = ({ asked }: CloseUp): boolean => asked > LEAN;

/** How much larger everything looks. */
export const magnified = ({ asked }: CloseUp): number =>
  asked <= LEAN
    ? asked
    : GLASSES.from * (GLASSES.to / GLASSES.from) ** ((asked - LEAN) / (ASK - LEAN));

export const ask = ({ asked }: CloseUp, factor: number): CloseUp => ({
  asked: Math.min(ASK, Math.max(1, asked * factor)),
});

/** Radians that hands holding binoculars wander, sideways and up. */
export const sway = (seconds: number): { yaw: number; pitch: number } => ({
  yaw: 0.0011 * Math.sin(seconds * 0.83) + 0.0005 * Math.sin(seconds * 2.9 + 1),
  pitch: 0.0009 * Math.sin(seconds * 1.17 + 2) + 0.0004 * Math.sin(seconds * 3.7),
});
