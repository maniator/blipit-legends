import { inkOn } from "@feat/broadcast/components/teamInk";
import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";

import type { ScoreboardFeed, TeamLook } from "../types";
import type { ParkDesign } from "./design";
import { fenceAt, offsetPoint } from "./layout";
import { MeshBuilder, type Point } from "./meshBuilder";
import { rowPath, TIERS } from "./stands";

const WIDTH = 1024;
const HEIGHT = 432;
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";

export interface Scoreboard {
  group: Group;
  show(feed: ScoreboardFeed): void;
  /** Scrolls the ribbon boards. */
  update(time: number, still: boolean): void;
  dispose(): void;
}

const ordinal = (n: number): string => {
  const tail = n % 100 > 10 && n % 100 < 14 ? "TH" : (["TH", "ST", "ND", "RD"][n % 10] ?? "TH");
  return `${n}${tail}`;
};

const fit = (g: CanvasRenderingContext2D, text: string, width: number, size: number): void => {
  g.font = `800 ${size}px ${FONT}`;
  const wide = g.measureText(text).width;
  if (wide > width) g.font = `800 ${(size * width) / wide}px ${FONT}`;
};

/** How much black goes over a team's color, so that the board looks lit and not painted. */
const SHADE = 0.35;

/** Dark ink where a light team color would swallow the board's usual pale letters, else null. */
const inkOnShaded = (primary: string): string | null => {
  const channels = primary.match(/[0-9a-f]{2}/gi) ?? [];
  const shaded = channels.map((hex) => Math.round(Number.parseInt(hex, 16) * (1 - SHADE)));
  const ink = inkOn(`#${shaded.map((value) => value.toString(16).padStart(2, "0")).join("")}`);
  return ink === inkOn("#000000") ? null : ink;
};

const drawBoard = (
  g: CanvasRenderingContext2D,
  feed: ScoreboardFeed,
  teams: readonly [TeamLook, TeamLook],
  park: string,
): void => {
  g.fillStyle = "#07100d";
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = "#e8dcc0";
  g.font = `700 34px Georgia, serif`;
  g.fillText(park.toUpperCase(), WIDTH / 2, 32);
  [feed.away, feed.home].forEach((name, i) => {
    const y = 66 + i * 118;
    g.fillStyle = teams[i]!.primary;
    g.fillRect(24, y, 650, 106);
    g.fillStyle = teams[i]!.secondary;
    g.fillRect(24, y, 14, 106);
    g.fillStyle = `rgba(0,0,0,${SHADE})`;
    g.fillRect(24, y, 650, 106);
    const ink = inkOnShaded(teams[i]!.primary);
    g.fillStyle = ink ?? "#ffffff";
    g.textAlign = "left";
    fit(g, name.toUpperCase(), 470, 62);
    g.fillText(name.toUpperCase(), 58, y + 56);
    g.textAlign = "right";
    g.font = `800 96px ${FONT}`;
    g.fillStyle = ink ?? "#ffe9a8";
    g.fillText(String(feed.score[i]), 654, y + 58);
  });
  g.textAlign = "center";
  g.fillStyle = "#9fb4aa";
  g.font = `700 30px ${FONT}`;
  g.fillText(feed.half === 0 ? "TOP" : "BOTTOM", 850, 90);
  g.fillStyle = "#ffffff";
  g.font = `800 120px ${FONT}`;
  g.fillText(ordinal(feed.inning), 850, 180);
  const lamps: [string, number, number, string][] = [
    ["BALL", feed.balls, 3, "#5fd068"],
    ["STRIKE", feed.strikes, 2, "#ffc53d"],
    ["OUT", feed.outs, 2, "#ff5e4d"],
  ];
  lamps.forEach(([label, lit, count, color], i) => {
    const x = 60 + i * 325;
    g.textAlign = "left";
    g.fillStyle = "#d6ddd8";
    g.font = `700 36px ${FONT}`;
    g.fillText(label, x, 366);
    for (let k = 0; k < count; k++) {
      g.beginPath();
      g.arc(x + 164 + k * 50, 365, 19, 0, Math.PI * 2);
      g.fillStyle = k < lit ? color : "#26332e";
      g.fill();
    }
  });
};

/** Main board above left-center and ribbon boards along the upper deck. */
export const createScoreboard = (
  design: ParkDesign,
  teams: readonly [TeamLook, TeamLook],
  painted: MeshBuilder,
  metal: MeshBuilder,
  brightness: number,
): Scoreboard => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  const u = fenceAt(-0.315);
  const [cx, cz] = offsetPoint(u, 21.5);
  const yaw = Math.atan2(-cx, -cz);
  const across = [Math.cos(yaw), -Math.sin(yaw)] as const;
  const ahead = [Math.sin(yaw), Math.cos(yaw)] as const;
  const at = (x: number, y: number, z: number): Point => [
    cx + across[0] * x + ahead[0] * z,
    y,
    cz + across[1] * x + ahead[1] * z,
  ];
  const half = 14;
  const low = 12.5;
  const high = low + (half * 2 * HEIGHT) / WIDTH;
  painted.box(at(0, low - 0.7, -0.9), [half + 0.8, (high - low + 1.4) / 2, 0.8], yaw, design.steel);
  painted.box(at(0, high + 0.7, -0.9), [half * 0.55, 1.1, 0.5], yaw, design.brick);
  for (const x of [-11, -4, 4, 11])
    metal.beam(at(x, 0, -1.2), at(x, high, -1.2), 0.7, design.steel);
  const face = new MeshBuilder().quad(at(-half, low, 0), at(half, low, 0), at(half, high, 0), at(-half, high, 0), "#ffffff", [[0, 0], [1, 0], [1, 1], [0, 1]]); // prettier-ignore
  const boardMaterial = new MeshBasicMaterial({ map: texture });
  boardMaterial.color.setScalar(brightness);
  const board = new Mesh(face.build(), boardMaterial);

  const ribbon = createRibbon(design, teams[1], brightness);
  const group = new Group();
  group.add(board, ribbon.mesh);
  let shown = "";
  const show = (feed: ScoreboardFeed): void => {
    const key = JSON.stringify(feed);
    if (!g || key === shown) return;
    shown = key;
    drawBoard(g, feed, teams, design.name);
    texture.needsUpdate = true;
  };
  show({
    away: teams[0].abbreviation,
    home: teams[1].abbreviation,
    score: [0, 0],
    inning: 1,
    half: 0,
    balls: 0,
    strikes: 0,
    outs: 0,
  });
  return {
    group,
    show,
    update: ribbon.update,
    dispose: () => {
      board.geometry.dispose();
      boardMaterial.dispose();
      texture.dispose();
      ribbon.dispose();
    },
  };
};

const createRibbon = (design: ParkDesign, home: TeamLook, brightness: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 32;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = home.primary;
    g.fillRect(0, 0, 1024, 32);
    g.fillStyle = `rgba(0,0,0,${SHADE})`;
    g.fillRect(0, 0, 1024, 32);
    g.fillStyle = inkOnShaded(home.primary) ?? "#fff4d2";
    g.font = `800 23px ${FONT}`;
    g.textBaseline = "middle";
    g.textAlign = "center";
    g.fillText(design.name.toUpperCase(), 256, 17);
    g.fillText(`LET'S GO ${home.abbreviation.toUpperCase()}`, 768, 17);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  const b = new MeshBuilder();
  for (const t of TIERS) {
    if (t.name !== "upper" && t.name !== "porch") continue;
    const path = rowPath(t.from, t.to, t.start - 0.3, 1.5);
    const line = (y: number): Point[] => path.map(([x, z]) => [x, y, z]);
    b.strip(line(t.baseHeight - 1.25), line(t.baseHeight - 0.35), "#ffffff", [1 / 28.8, 1]);
  }
  const material = new MeshBasicMaterial({ map: texture });
  material.color.setScalar(brightness * 0.85);
  const mesh = new Mesh(b.build(), material);
  return {
    mesh,
    update: (time: number, still: boolean): void => {
      texture.offset.x = still ? 0 : (time * 0.018) % 1;
    },
    dispose: (): void => {
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
};
