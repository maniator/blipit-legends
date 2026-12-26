import {
  type Camera,
  CanvasTexture,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  Sphere,
  SRGBColorSpace,
  type Texture,
  Vector3,
} from "three";

import { inkOn } from "../ink";
import type { ScoreboardFeed, TeamLook } from "../types";
import type { ParkDesign } from "./design";
import { fenceAt, offsetPoint } from "./layout";
import { MeshBuilder, type Point } from "./meshBuilder";
import { drawPage, drawStrip, isLively, SCREEN, STRIP } from "./screenPages";
import { createProgramme, type Page } from "./screenShow";
import { rowPath, TIERS } from "./stands";

const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const SCORE: Page = { kind: "break" };
/** Pictures a second while something on the screen moves. */
const RATE = 12;
/** A commercial is short and seldom, so a computer can afford it smoother. */
const AD_RATE = 24;
/** The moment of a commercial that viewers who want less movement see. */
const AD_STILL = 3.8;
/** Seconds a batter's card is up before a live picture may take its place. */
const CARD_SECONDS = 7;

export interface Scoreboard {
  group: Group;
  /** Returns true when the screen has just asked the crowd for noise. */
  show(feed: ScoreboardFeed): boolean;
  setPortrait(playerId: string, picture: CanvasImageSource): void;
  setLivePicture(picture: Texture | null): void;
  /** Whether a live picture would be up now, if there were one. */
  wantsLivePicture(): boolean;
  /** Moves the ribbon boards and whatever is on the big screen. */
  update(time: number, still: boolean, camera: Camera): void;
  dispose(): void;
}

interface ScoreboardOptions {
  design: ParkDesign;
  teams: readonly [TeamLook, TeamLook];
  builders: { painted: MeshBuilder; metal: MeshBuilder };
  brightness: number;
  /** Half the resolution, for phones. */
  small: boolean;
}

/** How much black goes over a team's color, so that the board looks lit and not painted. */
const SHADE = 0.35;

/** Dark ink where a light team color would swallow the board's usual pale letters, else null. */
const inkOnShaded = (primary: string): string | null => {
  const channels = primary.match(/[0-9a-f]{2}/gi) ?? [];
  const shaded = channels.map((hex) => Math.round(Number.parseInt(hex, 16) * (1 - SHADE)));
  const ink = inkOn(`#${shaded.map((value) => value.toString(16).padStart(2, "0")).join("")}`);
  return ink === inkOn("#000000") ? null : ink;
};

const createPanel = (size: { width: number; height: number }, scale: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = size.width * scale;
  canvas.height = size.height * scale;
  const ink = canvas.getContext("2d");
  ink?.scale(scale, scale);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { ink, texture };
};

/** Big screen above left-center with a line score beneath, and ribbon boards along the decks. */
export const createScoreboard = (options: ScoreboardOptions): Scoreboard => {
  const { design, teams, builders, brightness, small } = options;
  const { painted, metal } = builders;
  const screen = createPanel(SCREEN, small ? 0.5 : 1);
  const strip = createPanel(STRIP, 1);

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
  const half = 13;
  const low = 11.5;
  const middle = low + (half * 2 * STRIP.height) / STRIP.width;
  const foot = middle + 0.3;
  const high = foot + (half * 2 * SCREEN.height) / SCREEN.width;
  painted.box(at(0, low - 0.6, -0.9), [half + 0.7, (high - low + 1.2) / 2, 0.8], yaw, design.steel);
  for (const x of [-11, -4, 4, 11])
    metal.beam(at(x, 0, -1.2), at(x, high, -1.2), 0.7, design.steel);
  // Catwalk along the foot of the screen, where the crew gets at the panels.
  metal.beam(at(-half - 0.7, low - 0.6, 0.6), at(half + 0.7, low - 0.6, 0.6), 0.16, design.steel);
  metal.beam(
    at(-half - 0.7, low - 0.35, 0.75),
    at(half + 0.7, low - 0.35, 0.75),
    0.06,
    design.steel,
  );

  const createFace = (from: number, to: number, texture: Texture) => {
    const face = new MeshBuilder().quad(at(-half, from, 0), at(half, from, 0), at(half, to, 0), at(-half, to, 0), "#ffffff", [[0, 0], [1, 0], [1, 1], [0, 1]]); // prettier-ignore
    const material = new MeshBasicMaterial({ map: texture });
    material.color.setScalar(brightness);
    return new Mesh(face.build(), material);
  };
  const faces = [createFace(foot, high, screen.texture), createFace(low, middle, strip.texture)];
  const picture = faces[0]!.material;

  const ribbon = createRibbon(design, teams[1], brightness);
  const group = new Group();
  group.add(...faces, ribbon.mesh);

  const programme = createProgramme();
  const bounds = new Sphere(new Vector3(...at(0, (low + high) / 2, 0)), half * 1.3);
  const frustum = new Frustum();
  const clip = new Matrix4();
  let feed: ScoreboardFeed = {
    away: teams[0].abbreviation,
    home: teams[1].abbreviation,
    score: [0, 0],
    inning: 1,
    half: 0,
    balls: 0,
    strikes: 0,
    outs: 0,
  };
  let heard = "";
  let upNow: { id: string | null; since: number } = { id: null, since: 0 };
  let now = 0;
  let portrait: { id: string; picture: CanvasImageSource } | null = null;
  let live: Texture | null = null;
  let drawn: Page | null = null;
  let drawnAt = -Infinity;
  let stale = true;

  const show = (next: ScoreboardFeed): boolean => {
    const key = JSON.stringify(next);
    if (key === heard) return false;
    heard = key;
    feed = next;
    const before = programme.at(now).page;
    programme.follow(next, now);
    const { page } = programme.at(now);
    const { id } = next.stats?.batter ?? { id: null };
    if (id !== upNow.id) upNow = { id, since: now };
    stale = true;
    if (strip.ink) {
      drawStrip(strip.ink, feed, teams, programme.between);
      strip.texture.needsUpdate = true;
    }
    return page.kind === "noise" && page !== before;
  };

  const paint = (still: boolean): void => {
    const { page: due, since } = programme.at(now);
    // A race that does not move is no race: the score stays up instead.
    const page = still && due.kind === "show" ? SCORE : due;
    const rate = page.kind === "commercial" && !small ? AD_RATE : RATE;
    const moving = isLively(page) && !still && Math.abs(now - drawnAt) >= 1 / rate;
    if (!screen.ink || !(stale || page !== drawn || moving)) return;
    const own = portrait && portrait.id === feed.stats?.batter.id ? portrait.picture : null;
    const t = still ? (page.kind === "commercial" ? AD_STILL : 0) : now - since;
    drawPage(screen.ink, page, { feed, teams, park: design.name, t, still, portrait: own });
    screen.texture.needsUpdate = true;
    drawn = page;
    drawnAt = now;
    stale = false;
  };

  /** A batter is up, and their card has been seen. */
  const hasTime = (): boolean => {
    const { page, since } = programme.at(now);
    return page.kind === "batter" && now - Math.max(since, upNow.since) > CARD_SECONDS;
  };

  show({ ...feed });
  paint(true);
  return {
    group,
    show,
    setPortrait: (id, taken) => {
      portrait = { id, picture: taken };
      stale = true;
    },
    setLivePicture: (texture) => {
      live = texture;
    },
    wantsLivePicture: hasTime,
    update: (time, still, camera) => {
      now = time;
      ribbon.update(time, still);
      const onAir = live && hasTime() ? live : screen.texture;
      picture.map = onAir;
      if (onAir === live) return;
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      // Nobody is looking most of the time, and painting it costs a phone real work.
      if (frustum.setFromProjectionMatrix(clip).intersectsSphere(bounds)) paint(still);
    },
    dispose: () => {
      for (const { geometry, material } of faces) {
        geometry.dispose();
        material.dispose();
      }
      screen.texture.dispose();
      strip.texture.dispose();
      ribbon.dispose();
    },
  };
};

/** What the ribbon calls out, by name: letters are left for a team that isn't saved any more. */
const cheerFor = ({ logo, abbreviation }: TeamLook): string =>
  `LET'S GO ${(logo?.name.trim() || abbreviation).toUpperCase()}`;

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
    // Each has half of the ribbon. The widest names are squeezed a little rather than cut.
    g.fillText(design.name.toUpperCase(), 256, 17, 480);
    g.fillText(cheerFor(home), 768, 17, 480);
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
