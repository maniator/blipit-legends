import { indexFrom, unitFrom } from "../variety";

/** Drawbars from 16' to 1', 0–8 each, as an organist would write them. */
export interface Registration {
  lead: string;
  chord: string;
  bass: string;
  /** Loudness of the percussive attack on the lead manual. */
  percussion: number;
  /** Depth of the rotary cabinet, 0–1. */
  rotary: number;
}

/** What makes one ballpark's organ recognizable. */
export interface OrganIdentity {
  registration: Registration;
  /** Fuller sound for runs, home runs and later choruses. */
  bright: Registration;
  transpose: number;
  tempo: number;
  /** Seconds for the hall to fall silent. */
  hall: number;
}

const HOUSES: readonly Registration[] = [
  // Theater flutes with a warm sub
  { lead: "808604030", chord: "004420000", bass: "806000000", percussion: 0.12, rotary: 0.9 },
  // Classic ballpark: full foundation, bright top
  { lead: "688654224", chord: "005432000", bass: "807200000", percussion: 0.05, rotary: 0.7 },
  // Jazz combo with percussion
  { lead: "888000000", chord: "004430000", bass: "808000000", percussion: 0.35, rotary: 0.5 },
  // Roller rink: hollow and whistling
  { lead: "608080006", chord: "006040200", bass: "805000000", percussion: 0, rotary: 1 },
  // Fairground reeds
  { lead: "468864322", chord: "003543210", bass: "806400000", percussion: 0.08, rotary: 0.6 },
];

const FULL_ORGAN = "888868668";

/** Everything follows from the ballpark's name, so a home park always sounds like itself. */
export const createOrganIdentity = (identity: string): OrganIdentity => {
  const registration = HOUSES[indexFrom(`${identity}|organ`, HOUSES.length)];
  return {
    registration,
    bright: { ...registration, lead: FULL_ORGAN, chord: "007654321" },
    transpose: indexFrom(`${identity}|key`, 6) - 2,
    tempo: 0.95 + unitFrom(`${identity}|tempo`) * 0.12,
    hall: 1.6 + unitFrom(`${identity}|hall`) * 1.2,
  };
};
