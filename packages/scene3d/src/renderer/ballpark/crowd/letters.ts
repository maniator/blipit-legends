import { CanvasTexture, SRGBColorSpace } from "three";

import { paintRow } from "../../logoRow";
import type { DrawFieldLogo, TeamLook } from "../../types";
import { logoOf } from "../fieldLogos";

const TILE = 128;
const COLUMNS = 8;

/** Paired away/home tiles: chest letters, club logos, then each player's back. */
export const createLetters = (
  teams: readonly [TeamLook, TeamLook],
  draw?: DrawFieldLogo,
): CanvasTexture => {
  const canvas = document.createElement("canvas");
  const players = Math.max(...teams.map((team) => team.fanShirts?.length ?? 0));
  canvas.width = TILE * COLUMNS;
  canvas.height = TILE * Math.ceil((4 + players * 2) / COLUMNS);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const g = canvas.getContext("2d");
  if (!g) return texture;
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  teams.forEach((team, side) => {
    g.font = "italic 900 82px Georgia, serif";
    g.fillText(team.abbreviation, (side + 0.5) * TILE, 66, 112);
    team.fanShirts?.forEach(({ name, number }, i) => {
      const tile = 4 + 2 * i + side;
      const x = ((tile % COLUMNS) + 0.5) * TILE;
      const y = Math.floor(tile / COLUMNS) * TILE;
      g.font = "bold 22px Arial, sans-serif";
      g.fillText(name, x, y + 18, 118);
      g.font = "900 94px Arial, sans-serif";
      g.fillText(String(number), x, y + 81, 110);
    });
    // Show initials while the SVG decodes, or permanently if painting is unavailable.
    const left = (2 + side) * TILE;
    g.drawImage(canvas, side * TILE, 0, TILE, TILE, left, 0, TILE, TILE);
    void logoOf({ ...team, ...team.fanColors }, draw)
      .then((svg) => paintRow([svg], TILE))
      .then((pixels) => {
        if (!pixels) return;
        g.putImageData(pixels, left, 0);
        texture.needsUpdate = true;
      })
      .catch(() => {
        // A failed SVG decode leaves the initials in place.
      });
  });
  return texture;
};
