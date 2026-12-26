import type { DemoLooks } from "./demoTeamTypes";

/** Who looks how on the Legends. Written down for good: see `DemoLooks`. */
export const LAKEWOOD_LOOKS: DemoLooks = {
  "Trevor Walsh": {
    ...{ jerseyNumber: 2, fielding: 56, throwingHand: "R" },
    look: {
      ...{ face: "police-male-01", tint: 0.7, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 176.26, bulk: 0.2, softness: 0.54 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#9a5a2c", batColor: "#b98550" },
    },
  },
  "Dominic Santos": {
    ...{ jerseyNumber: 24, fielding: 69, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-08", tint: 1, beard: { goatee: 0, full: 0.39, scruff: 0.25 } },
      ...{ height: 191.39, bulk: 0.51, softness: 0.36 },
      ...{ highSocks: true, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#7a4021", batColor: "#8c4a2a" },
    },
  },
  "Leo Martinez": {
    ...{ jerseyNumber: 50, fielding: 59, throwingHand: "L" },
    look: {
      ...{ face: "male-adult-07", tint: 0.72, beard: { goatee: 0, full: 0.35, scruff: 0.25 } },
      ...{ height: 180.12, bulk: 0, softness: 0.39 },
      ...{ highSocks: true, longSleeves: true, battingGloves: false },
      ...{ battingGloveShade: "light", shoeShade: "black" },
      ...{ gloveColor: "#b27a43", batColor: "#b98550" },
    },
  },
  "Patrick O'Brien": {
    ...{ jerseyNumber: 58, fielding: 50, throwingHand: "R" },
    look: {
      ...{ face: "sports-male-01", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 191.94, bulk: 0.62, softness: 0.05 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#9a5a2c", batColor: "#b98550" },
    },
  },
  "Cole Henderson": {
    ...{ jerseyNumber: 44, fielding: 63, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-01", tint: 1, beard: { goatee: 0, full: 1, scruff: 0.4 } },
      ...{ height: 189.3, bulk: 0.05, softness: 0.29 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#33241c", batColor: "#8c4a2a" },
    },
  },
  "Ryan Nguyen": {
    ...{ jerseyNumber: 7, fielding: 76, throwingHand: "R" },
    look: {
      ...{ face: "medical-male-02", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 194.76, bulk: 0.01, softness: 0.49 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#5b2d1a", batColor: "#3a2418" },
    },
  },
  "Alex Patel": {
    ...{ jerseyNumber: 34, fielding: 44, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-11", tint: 1, beard: { goatee: 0, full: 0.36, scruff: 0.25 } },
      ...{ height: 187.57, bulk: 0.27, softness: 0.8 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "light" },
      ...{ gloveColor: "#33241c", batColor: "#c79a63" },
    },
  },
  "Sean McCoy": {
    ...{ jerseyNumber: 46, fielding: 57, throwingHand: "R" },
    look: {
      ...{ face: "police-male-07", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 183.27, bulk: 0.4, softness: 0.49 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#3a2418" },
    },
  },
  "Jake Flores": {
    ...{ jerseyNumber: 45, fielding: 70, throwingHand: "R" },
    look: {
      ...{ face: "business-male-03", tint: 1, beard: { goatee: 0, full: 0.88, scruff: 0.4 } },
      ...{ height: 186.85, bulk: 0.79, softness: 0.65 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "black" },
      ...{ gloveColor: "#b27a43", batColor: "#1d1715" },
    },
  },
  "Mike Garcia": {
    ...{ jerseyNumber: 28, fielding: 57, throwingHand: "R" },
    look: {
      ...{ face: "business-male-02", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 194.32, bulk: 0.09, softness: 0.58 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "light" },
      ...{ gloveColor: "#b27a43", batColor: "#3a2418" },
    },
  },
  "Noah Williams": {
    ...{ jerseyNumber: 20, fielding: 66, throwingHand: "L" },
    look: {
      ...{ face: "military-male-06", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 192.38, bulk: 1, softness: 0.13 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "light" },
      ...{ gloveColor: "#9a5a2c", batColor: "#8c4a2a" },
    },
  },
  "Chris Baker": {
    ...{ jerseyNumber: 23, fielding: 60, throwingHand: "R" },
    look: {
      ...{ face: "sports-male-04", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 186, bulk: 0.18, softness: 0.19 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "black" },
      ...{ gloveColor: "#b27a43", batColor: "#8c4a2a" },
    },
  },
  "Sam Turner": {
    ...{ jerseyNumber: 27, fielding: 47, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-20", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 185.03, bulk: 0.27, softness: 0.47 },
      ...{ highSocks: false, longSleeves: false, battingGloves: false },
      ...{ battingGloveShade: "light", shoeShade: "light" },
      ...{ gloveColor: "#7a4021", batColor: "#1d1715" },
    },
  },
  "Victor Cruz": {
    ...{ jerseyNumber: 54, fielding: 52 },
    look: {
      ...{ face: "business-male-06", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 189.6, bulk: -0.13, softness: 0 },
      ...{ highSocks: true, longSleeves: false, battingGloves: false },
      ...{ battingGloveShade: "light", shoeShade: "black" },
      ...{ gloveColor: "#9a5a2c", batColor: "#c79a63" },
    },
  },
  "Eric Dawson": {
    ...{ jerseyNumber: 60, fielding: 65 },
    look: {
      ...{ face: "sports-male-02", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 189.45, bulk: -0.24, softness: 0 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#33241c", batColor: "#3a2418" },
    },
  },
  "Todd Morrison": {
    ...{ jerseyNumber: 16, fielding: 48 },
    look: {
      ...{ face: "male-adult-16", tint: 1, beard: { goatee: 0, full: 0, scruff: 0.7 } },
      ...{ height: 189.81, bulk: -0.47, softness: 0 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#5b2d1a", batColor: "#8c4a2a" },
    },
  },
  "Jared Kim": {
    ...{ jerseyNumber: 63, fielding: 61 },
    look: {
      ...{ face: "construction-male-08", tint: 0.55, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 194.57, bulk: 0.08, softness: 0.35 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "light" },
      ...{ gloveColor: "#b27a43", batColor: "#c79a63" },
    },
  },
  "Gavin Holt": {
    ...{ jerseyNumber: 37, fielding: 67 },
    look: {
      ...{ face: "business-male-05", tint: 0.62, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 184.45, bulk: 0.47, softness: 0.15 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "black" },
      ...{ gloveColor: "#33241c", batColor: "#1d1715" },
    },
  },
  "Marco Tavares": {
    ...{ jerseyNumber: 19, fielding: 58 },
    look: {
      ...{ face: "male-adult-12", tint: 0.8, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 187.95, bulk: 0.63, softness: 0.4 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#b27a43", batColor: "#3a2418" },
    },
  },
  "Peter Lindgren": {
    ...{ jerseyNumber: 12, fielding: 64 },
    look: {
      ...{ face: "male-adult-10", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 183.86, bulk: -0.54, softness: 0.26 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "light" },
      ...{ gloveColor: "#33241c", batColor: "#8c4a2a" },
    },
  },
  "Dante Rossi": {
    ...{ jerseyNumber: 11, fielding: 54 },
    look: {
      ...{ face: "male-adult-16", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 183.44, bulk: -0.04, softness: 0.45 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#c79a63" },
    },
  },
  "Ben Ashworth": {
    ...{ jerseyNumber: 8, fielding: 66 },
    look: {
      ...{ face: "police-male-07", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 197.45, bulk: -0.66, softness: 0 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "black" },
      ...{ gloveColor: "#5b2d1a", batColor: "#1d1715" },
    },
  },
  "Hector Palomo": {
    ...{ jerseyNumber: 17, fielding: 56 },
    look: {
      ...{ face: "male-adult-20", tint: 1, beard: { goatee: 0, full: 0.42, scruff: 0.25 } },
      ...{ height: 183.5, bulk: -0.37, softness: 0 },
      ...{ highSocks: true, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#9a5a2c", batColor: "#1d1715" },
    },
  },
  "Quinn Foster": {
    ...{ jerseyNumber: 68, fielding: 69 },
    look: {
      ...{ face: "male-adult-07", tint: 0.72, beard: { goatee: 0, full: 0.36, scruff: 0.25 } },
      ...{ height: 194.82, bulk: 0.04, softness: 0.04 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#b98550" },
    },
  },
  "Isaac Boyd": {
    ...{ jerseyNumber: 59, fielding: 56 },
    look: {
      ...{ face: "construction-male-08", tint: 0.55, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 187.71, bulk: -0.55, softness: 0.33 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#b27a43", batColor: "#c79a63" },
    },
  },
  "Tomas Rivas": {
    ...{ jerseyNumber: 42, fielding: 43 },
    look: {
      ...{ face: "medical-male-02", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 185.08, bulk: 0.46, softness: 0 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "light" },
      ...{ gloveColor: "#33241c", batColor: "#3a2418" },
    },
  },
};
