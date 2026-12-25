import type { BattedBallType } from "@feat/gameplay/context/pitchSimulation";

/**
 * Said as the ball leaves the bat. Chosen from the kind of contact and nothing else: the same
 * words must be possible whether it is caught, falls in, or leaves the park.
 */
export const CONTACT: Record<BattedBallType | "bunt", string[]> = {
  pop_up: [
    "Popped up.",
    "Popped it up.",
    "High in the air.",
    "Got under it.",
    "Pop-up {towardSide}.",
  ],
  weak_grounder: [
    "Tapped on the ground.",
    "Rolled over on it.",
    "Topped it.",
    "Hit on the ground, softly.",
    "A dribbler.",
    "A little bouncer.",
    "Slow roller.",
    "Chopped on the ground {towardSide}.",
    "Bouncer {towardSide}.",
  ],
  hard_grounder: [
    "Hard on the ground!",
    "Hit sharply.",
    "Smoked on the ground {towardSide}!",
    "Ground ball, hit hard.",
    "Sharp grounder {towardSide}.",
    "Ripped on the ground!",
  ],
  line_drive: [
    "Line drive!",
    "That's lined {toward}!",
    "That's hit on a line!",
    "A line drive {toward}!",
    "That one's stung!",
    "That one's ripped {toward}!",
    "Squared up!",
  ],
  medium_fly: [
    "In the air.",
    "Fly ball {toward}.",
    "Lifted in the air {toward}.",
    "Hit in the air.",
    "Up in the air {toward}.",
    "Lofted {toward}.",
  ],
  deep_fly: [
    "Hit in the air, and hit well!",
    "Swung on and driven {toward}!",
    "Hit high, hit deep!",
    "That one's driven {toward}!",
    "That one's got a ride!",
    "A deep drive {toward}!",
    "Hit a long way {toward}!",
    "Fly ball, well hit {toward}!",
  ],
  bunt: ["Bunted!", "Squares, and gets it down.", "The bunt is down.", "Lays it down."],
};
/** Radio adds a picture while the ball is in flight. */
export const FLIGHT_RADIO: Partial<Record<BattedBallType | "bunt", string[]>> = {
  pop_up: ["Everybody's looking straight up.", "The infield gathers."],
  medium_fly: ["{fielder} on the move.", "The outfield is giving chase."],
  deep_fly: [
    "{fielder} is going back.",
    "Back toward the track.",
    "The outfielder turns and runs.",
  ],
};
