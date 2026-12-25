import { generatePlayerId } from "@storage/generateId";

import type { EditorBatterPlayer, EditorPitcherPlayer } from "./editorState";

export const makeBlankBatter = (position = ""): EditorBatterPlayer => ({
  id: generatePlayerId(),
  name: "",
  role: "batter",
  position,
  handedness: "R",
  // Even, and exactly at the stat cap with an average glove.
  contact: 50,
  power: 50,
  speed: 50,
  fielding: 60,
  givenFielding: 60,
});

export const makeBlankPitcher = (position = ""): EditorPitcherPlayer => ({
  id: generatePlayerId(),
  name: "",
  role: "pitcher",
  position,
  handedness: "R",
  velocity: 50,
  control: 50,
  movement: 50,
});
