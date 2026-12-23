import type { EditorBatterPlayer, EditorPitcherPlayer } from "./editorState";
import { makePlayerId } from "./editorState";

export const makeBlankBatter = (position = ""): EditorBatterPlayer => ({
  id: makePlayerId(),
  name: "",
  role: "batter",
  position,
  handedness: "R",
  // Even, and within the stat cap whatever their glove.
  contact: 50,
  power: 50,
  speed: 50,
});

export const makeBlankPitcher = (position = ""): EditorPitcherPlayer => ({
  id: makePlayerId(),
  name: "",
  role: "pitcher",
  position,
  handedness: "R",
  velocity: 50,
  control: 50,
  movement: 50,
});
