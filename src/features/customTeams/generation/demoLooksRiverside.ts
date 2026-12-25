import type { DemoLooks } from "./demoTeamTypes";

/** Who looks how on the Rockets. Written down for good: see `DemoLooks`. */
export const RIVERSIDE_LOOKS: DemoLooks = {
  "Marcus Rivera": {
    ...{ jerseyNumber: 11, fielding: 56, throwingHand: "R" },
    look: {
      ...{ face: "sports-male-02", tint: 1, beard: { goatee: 0, full: 0.39, scruff: 0.25 } },
      ...{ height: 182.59, bulk: 0.71, softness: 0.71 },
      ...{ highSocks: true, longSleeves: false, battingGloves: false },
      ...{ battingGloveShade: "light", shoeShade: "black" },
      ...{ gloveColor: "#9a5a2c", batColor: "#8c4a2a" },
    },
  },
  "Jordan Hayes": {
    ...{ jerseyNumber: 15, fielding: 66, throwingHand: "R" },
    look: {
      ...{ face: "business-male-05", tint: 0.62, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 192.19, bulk: 0.82, softness: 0.09 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#8c4a2a" },
    },
  },
  "Tyler Brooks": {
    ...{ jerseyNumber: 48, fielding: 53, throwingHand: "R" },
    look: {
      ...{ face: "military-male-06", tint: 1.4, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 186.98, bulk: -0.09, softness: 0.54 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#b27a43", batColor: "#8c4a2a" },
    },
  },
  "Devon Carter": {
    ...{ jerseyNumber: 40, fielding: 62, throwingHand: "L" },
    look: {
      ...{ face: "police-male-07", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 184.77, bulk: 0.48, softness: 0.5 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "light" },
      ...{ gloveColor: "#b27a43", batColor: "#b98550" },
    },
  },
  "Malik Johnson": {
    ...{ jerseyNumber: 30, fielding: 63, throwingHand: "R" },
    look: {
      ...{ face: "business-male-06", tint: 1, beard: { goatee: 0, full: 0.95, scruff: 0.4 } },
      ...{ height: 184.78, bulk: -0.05, softness: 0 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "black" },
      ...{ gloveColor: "#7a4021", batColor: "#8c4a2a" },
    },
  },
  "Ethan Torres": {
    ...{ jerseyNumber: 22, fielding: 50, throwingHand: "R" },
    look: {
      ...{ face: "police-male-01", tint: 0.7, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 184.48, bulk: 0, softness: 0.6 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "light" },
      ...{ gloveColor: "#9a5a2c", batColor: "#3a2418" },
    },
  },
  "Sean Mitchell": {
    ...{ jerseyNumber: 55, fielding: 60, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-07", tint: 0.72, beard: { goatee: 0, full: 0.44, scruff: 0.25 } },
      ...{ height: 178.4, bulk: 0.18, softness: 0.7 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#b27a43", batColor: "#8c4a2a" },
    },
  },
  "Aaron Pena": {
    ...{ jerseyNumber: 21, fielding: 69, throwingHand: "R" },
    look: {
      ...{ face: "sports-male-01", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 188.33, bulk: 0.1, softness: 0.22 },
      ...{ highSocks: true, longSleeves: false, battingGloves: false },
      ...{ battingGloveShade: "light", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#b98550" },
    },
  },
  "Kyle Simmons": {
    ...{ jerseyNumber: 26, fielding: 48, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-10", tint: 0.8, beard: { goatee: 0, full: 0.4, scruff: 0.25 } },
      ...{ height: 185.35, bulk: 0.18, softness: 0.54 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#5b2d1a", batColor: "#8c4a2a" },
    },
  },
  "Carlos Reyes": {
    ...{ jerseyNumber: 28, fielding: 58, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-11", tint: 1, beard: { goatee: 0, full: 0.33, scruff: 0.25 } },
      ...{ height: 187.05, bulk: 1, softness: 0.4 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#5b2d1a", batColor: "#3a2418" },
    },
  },
  "Omar Diaz": {
    ...{ jerseyNumber: 57, fielding: 49, throwingHand: "L" },
    look: {
      ...{ face: "construction-male-08", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 196.16, bulk: 0.53, softness: 0.35 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#5b2d1a", batColor: "#1d1715" },
    },
  },
  "Justin Lee": {
    ...{ jerseyNumber: 4, fielding: 62, throwingHand: "R" },
    look: {
      ...{ face: "male-adult-01", tint: 1, beard: { goatee: 0.83, full: 0, scruff: 0 } },
      ...{ height: 193.99, bulk: -0.16, softness: 0.53 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#c79a63" },
    },
  },
  "Brandon Cruz": {
    ...{ jerseyNumber: 35, fielding: 75, throwingHand: "R" },
    look: {
      ...{ face: "medical-male-02", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 180.81, bulk: -0.08, softness: 0.05 },
      ...{ highSocks: false, longSleeves: false, battingGloves: false },
      ...{ battingGloveShade: "light", shoeShade: "club" },
      ...{ gloveColor: "#5b2d1a", batColor: "#8c4a2a" },
    },
  },
  "Rafael Gomez": {
    ...{ jerseyNumber: 18, fielding: 60 },
    look: {
      ...{ face: "male-adult-08", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 189.99, bulk: 0.45, softness: 0 },
      ...{ highSocks: true, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "light" },
      ...{ gloveColor: "#9a5a2c", batColor: "#b98550" },
    },
  },
  "Darius Webb": {
    ...{ jerseyNumber: 17, fielding: 69 },
    look: {
      ...{ face: "male-adult-16", tint: 1, beard: { goatee: 0, full: 0.35, scruff: 0.25 } },
      ...{ height: 188.15, bulk: -0.92, softness: 0.34 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "light", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#c79a63" },
    },
  },
  "Lance Freeman": {
    ...{ jerseyNumber: 39, fielding: 56 },
    look: {
      ...{ face: "sports-male-04", tint: 1, beard: { goatee: 0.96, full: 0, scruff: 0 } },
      ...{ height: 185.59, bulk: -0.03, softness: 0.26 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "light" },
      ...{ gloveColor: "#9a5a2c", batColor: "#b98550" },
    },
  },
  "Nathan Park": {
    ...{ jerseyNumber: 5, fielding: 43 },
    look: {
      ...{ face: "male-adult-12", tint: 1.35, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 183.59, bulk: -0.03, softness: 0 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "club" },
      ...{ gloveColor: "#33241c", batColor: "#8c4a2a" },
    },
  },
  "Wesley Hart": {
    ...{ jerseyNumber: 58, fielding: 44 },
    look: {
      ...{ face: "male-adult-20", tint: 1, beard: { goatee: 0, full: 0.38, scruff: 0.25 } },
      ...{ height: 181.3, bulk: -0.17, softness: 0.62 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "black" },
      ...{ gloveColor: "#5b2d1a", batColor: "#b98550" },
    },
  },
  "Andre Sullivan": {
    ...{ jerseyNumber: 41, fielding: 76 },
    look: {
      ...{ face: "male-adult-12", tint: 1.35, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 192.38, bulk: 0.18, softness: 0.5 },
      ...{ highSocks: false, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "light" },
      ...{ gloveColor: "#5b2d1a", batColor: "#c79a63" },
    },
  },
  "Emilio Vance": {
    ...{ jerseyNumber: 63, fielding: 63 },
    look: {
      ...{ face: "male-adult-16", tint: 1, beard: { goatee: 0, full: 0.41, scruff: 0.25 } },
      ...{ height: 194.8, bulk: -0.46, softness: 0 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "light" },
      ...{ gloveColor: "#7a4021", batColor: "#b98550" },
    },
  },
  "Colin Pierce": {
    ...{ jerseyNumber: 12, fielding: 50 },
    look: {
      ...{ face: "police-male-01", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 187.61, bulk: -0.07, softness: 0.19 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "club", shoeShade: "black" },
      ...{ gloveColor: "#9a5a2c", batColor: "#c79a63" },
    },
  },
  "Desmond Ford": {
    ...{ jerseyNumber: 23, fielding: 68 },
    look: {
      ...{ face: "sports-male-04", tint: 1, beard: { goatee: 0, full: 0, scruff: 0.98 } },
      ...{ height: 187.95, bulk: -0.09, softness: 0 },
      ...{ highSocks: true, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#33241c", batColor: "#8c4a2a" },
    },
  },
  "Ray Castillo": {
    ...{ jerseyNumber: 59, fielding: 55 },
    look: {
      ...{ face: "sports-male-02", tint: 1, beard: { goatee: 0, full: 0.4, scruff: 0.25 } },
      ...{ height: 183.87, bulk: -0.06, softness: 0 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#c79a63" },
    },
  },
  "Owen Barrett": {
    ...{ jerseyNumber: 1, fielding: 62 },
    look: {
      ...{ face: "male-adult-01", tint: 1, beard: { goatee: 0, full: 0.44, scruff: 0.25 } },
      ...{ height: 188.68, bulk: -0.08, softness: 0 },
      ...{ highSocks: true, longSleeves: true, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#7a4021", batColor: "#8c4a2a" },
    },
  },
  "Troy Maddox": {
    ...{ jerseyNumber: 19, fielding: 75 },
    look: {
      ...{ face: "business-male-02", tint: 1, beard: { goatee: 0, full: 0.77, scruff: 0.4 } },
      ...{ height: 183.88, bulk: 0.21, softness: 0.49 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "black" },
      ...{ gloveColor: "#33241c", batColor: "#b98550" },
    },
  },
  "Luis Cordova": {
    ...{ jerseyNumber: 37, fielding: 66 },
    look: {
      ...{ face: "business-male-03", tint: 1, beard: { goatee: 0, full: 0, scruff: 0 } },
      ...{ height: 200.16, bulk: -0.51, softness: 0.51 },
      ...{ highSocks: false, longSleeves: false, battingGloves: true },
      ...{ battingGloveShade: "black", shoeShade: "club" },
      ...{ gloveColor: "#5b2d1a", batColor: "#1d1715" },
    },
  },
};
