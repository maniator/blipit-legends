import { pitchName, type PitchType } from "@feat/gameplay/constants/pitchTypes";

/** What the radar gun and the scoreboard say about a pitch. */
export interface PitchReading {
  /** What the pitcher threw, also when it was bunted. */
  pitch: PitchType;
  /** At release, in whole miles an hour. */
  milesPerHour: number;
}

/** "94 mph Fastball" */
export const readingText = ({ pitch, milesPerHour }: PitchReading): string =>
  `${milesPerHour} mph ${pitchName(pitch)}`;
