/**
 * Pitch locations: where every pitch crossed the plate.
 *
 * `recordPitch` is applied by the root reducer after each pitch. Consumers read
 * `State.atBatPitches`; they should never work a location out for themselves.
 */
export type { LocatePitchOptions } from "./locatePitch";
export { locatePitch } from "./locatePitch";
export type { PitchReading } from "./reading";
export { readingText } from "./reading";
export { describePitch, recordPitch } from "./recordPitch";
export type { PitchLocation, PitchRecord, RecordedPitchOutcome } from "./types";
