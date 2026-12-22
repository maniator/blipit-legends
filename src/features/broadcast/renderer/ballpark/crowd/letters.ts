import { CanvasTexture } from "three";

import type { TeamLook } from "../../types";

/** Club names and numerals for shirts: visitors, home, then 0-9. */
export const createLetters = (teams: readonly [TeamLook, TeamLook]): CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    teams.forEach((team, i) => {
      g.font = "italic 900 128px Georgia, 'Times New Roman', serif";
      g.fillText(team.abbreviation, 256, 68 + i * 128, 480);
    });
    g.font = "900 104px Inter, 'Helvetica Neue', Arial, sans-serif";
    for (let n = 0; n < 10; n++) g.fillText(String(n), (n + 0.5) * 51.2, 326, 46);
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
};
