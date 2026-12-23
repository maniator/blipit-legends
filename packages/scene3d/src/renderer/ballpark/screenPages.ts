import { drawCommercial, drawShow } from "../../bigscreen";
import { inkOn } from "../ink";
import type { ScoreboardFeed, TeamLook } from "../types";
import { shade } from "./bowl";
import type { Page, Shout } from "./screenShow";

/** Paints the big screen's pages and the line score under it. All sizes are in a fixed layout. */

export const SCREEN = { width: 1024, height: 576 } as const;
export const STRIP = { width: 1024, height: 144 } as const;

const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const INNINGS = 9;

/** A still picture stays the same one, whatever the voice has got to. */
const UNASKED = { asks: Infinity, answers: Infinity, punch: Infinity };

type Ink = CanvasRenderingContext2D;
type Teams = readonly [TeamLook, TeamLook];

export interface PageContext {
  feed: ScoreboardFeed;
  teams: Teams;
  park: string;
  /** Seconds this page has been up; frozen for viewers who want less movement. */
  t: number;
  /** One picture is all the viewer gets, since they want less movement. */
  still?: boolean;
  /** A picture of the batter, when a camera has taken one. */
  portrait: CanvasImageSource | null;
}

interface TextStyle {
  size: number;
  /** Longest it may run; longer words are set smaller. */
  room?: number;
  color?: string;
  align?: CanvasTextAlign;
  weight?: number;
}

const write = (g: Ink, text: string, x: number, y: number, style: TextStyle): void => {
  const { size, room = Infinity, color = "#ffffff", align = "left", weight = 800 } = style;
  g.font = `${weight} ${size}px ${FONT}`;
  const wide = g.measureText(text).width;
  if (wide > room) g.font = `${weight} ${(size * room) / wide}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, x, y);
};

/** A team's color, deepened when it is too light for the screen's pale letters. */
const underPaleInk = (color: string): string =>
  inkOn(color) === inkOn("#000000") ? color : shade(color, 0.42);

/** The club's colour, darkened toward the edges as on a printed card. */
const backdrop = (g: Ink, color: string, x: number, w: number): void => {
  const { height } = SCREEN;
  g.fillStyle = underPaleInk(color);
  g.fillRect(x, 0, w, height);
  const falloff = g.createLinearGradient(0, 0, 0, height);
  falloff.addColorStop(0, "rgba(0,0,0,0.25)");
  falloff.addColorStop(1, "rgba(0,0,0,0.68)");
  g.fillStyle = falloff;
  g.fillRect(x, 0, w, height);
};

const ordinal = (n: number): string => {
  const tail = n % 100 > 10 && n % 100 < 14 ? "TH" : (["TH", "ST", "ND", "RD"][n % 10] ?? "TH");
  return `${n}${tail}`;
};

const batterPage = (g: Ink, { feed, teams, portrait }: PageContext): void => {
  const { batter, pitcher } = feed.stats!;
  const team = teams[feed.half];
  backdrop(g, team.primary, 0, SCREEN.width);
  if (portrait) g.drawImage(portrait, 0, 0, 400, 450);
  else write(g, team.abbreviation, 200, 225, { size: 150, room: 340, align: "center", color: team.secondary }); // prettier-ignore
  g.fillStyle = team.secondary;
  g.fillRect(400, 0, 8, 450);
  write(g, "NOW BATTING", 446, 58, { size: 34, color: "#d7dcd9", weight: 700 });
  write(g, batter.name.toUpperCase(), 446, 130, { size: 78, room: 550 });
  const { today } = batter;
  const unseen = knowsHow(feed) ? "FIRST TIME UP TODAY" : "";
  write(g, today ? "TODAY" : unseen, 446, 226, { size: 34, color: "#d7dcd9", weight: 700 }); // prettier-ignore
  if (today) {
    const [average, ...rest] = today.split(", ");
    write(g, average!.replaceAll("-", " ").toUpperCase(), 446, 302, { size: 92, room: 550 });
    write(g, rest.join("   "), 446, 392, { size: 48, room: 550, color: "#ffe08a" });
  }
  g.fillStyle = "rgba(0,0,0,0.72)";
  g.fillRect(0, 450, SCREEN.width, 126);
  g.fillStyle = teams[1 - feed.half]!.primary;
  g.fillRect(0, 450, 16, 126);
  write(g, "PITCHING", 44, 484, { size: 28, color: "#aeb8b2", weight: 700 });
  write(g, pitcher.name.toUpperCase(), 44, 533, { size: 50, room: 520 });
  const numbers: [string, number | null, number][] = [
    ["PITCHES", pitcher.pitches, 720],
    ["STRIKEOUTS", pitcher.strikeouts, 910],
  ];
  for (const [label, value, x] of numbers) {
    if (value === null) continue;
    write(g, label, x, 484, { size: 28, color: "#aeb8b2", weight: 700, align: "center" });
    write(g, String(value), x, 535, { size: 58, align: "center" });
  }
};

const scorePage = (g: Ink, { feed, teams }: PageContext, title: string): void => {
  g.fillStyle = "#0b1210";
  g.fillRect(0, 0, SCREEN.width, SCREEN.height);
  teams.forEach((team, i) => {
    const x = i * 512;
    backdrop(g, team.primary, x + 6, 500);
    write(g, team.abbreviation, x + 256, 190, { size: 110, room: 420, align: "center" });
    write(g, String(feed.score[i]), x + 256, 370, { size: 230, align: "center" });
    if (!knowsHow(feed)) return;
    const { hits } = feed.stats!;
    const label = `${hits[i]} ${hits[i] === 1 ? "HIT" : "HITS"}`;
    write(g, label, x + 256, 520, { size: 44, align: "center", color: "#d7dcd9" });
  });
  g.fillStyle = "#0b1210";
  g.fillRect(0, 0, SCREEN.width, 96);
  write(g, title, 512, 50, { size: 54, room: 960, align: "center", color: "#ffe08a" });
};

const breakTitle = ({ inning, half }: ScoreboardFeed): string =>
  half === 1 ? `MIDDLE OF THE ${ordinal(inning)}` : `END OF THE ${ordinal(inning - 1)}`;

const welcomePage = (g: Ink, { teams, park }: PageContext): void => {
  backdrop(g, teams[1].primary, 0, SCREEN.width);
  write(g, "WELCOME TO", 512, 130, { size: 46, align: "center", color: "#e6ebe7", weight: 700 });
  write(g, park.toUpperCase(), 512, 235, { size: 116, room: 940, align: "center" });
  const [away, home] = teams;
  write(g, `${away.abbreviation}  AT  ${home.abbreviation}`, 512, 430, {
    size: 84,
    room: 900,
    align: "center",
    color: "#ffe08a",
  });
};

/** Slanted bars sweeping across, behind words that beat. */
const party = (g: Ink, { teams, t }: PageContext, lines: readonly string[], beat: number): void => {
  const [, home] = teams;
  const { width, height } = SCREEN;
  g.fillStyle = underPaleInk(home.primary);
  g.fillRect(0, 0, width, height);
  const step = 180;
  g.fillStyle = "rgba(0,0,0,0.34)";
  for (let x = ((t * 260) % step) - step * 4; x < width; x += step) {
    g.beginPath();
    g.moveTo(x, height);
    g.lineTo(x + 330, 0);
    g.lineTo(x + 330 + step / 2, 0);
    g.lineTo(x + step / 2, height);
    g.fill();
  }
  const pulse = 1 + 0.07 * Math.exp(-5 * ((t * beat) % 1));
  const size = lines.length > 1 ? 190 : 260;
  lines.forEach((line, i) => {
    const y = height / 2 + (i - (lines.length - 1) / 2) * 205;
    g.lineJoin = "round";
    g.font = `900 ${size * pulse}px ${FONT}`;
    const fits = Math.min(1, (900 * pulse) / g.measureText(line).width);
    const style = { size: size * pulse * fits, align: "center", weight: 900 } as const;
    write(g, line, 512 + 6, y + 8, { ...style, color: "rgba(0,0,0,0.55)" });
    write(g, line, 512, y, { ...style, color: i % 2 ? "#ffe08a" : "#ffffff" });
  });
};

const SHOUTS: Record<Shout, (count: number, home: string) => string[]> = {
  win: (_, home) => [home.toUpperCase(), "WIN!"],
  homerun: (runs) => (runs === 4 ? ["GRAND", "SLAM!"] : ["HOME", "RUN!"]),
  runs: (runs) => (runs === 1 ? ["RUN", "SCORES!"] : [`${runs} RUNS`, "SCORE!"]),
  strikeout: (count) => [
    "STRIKEOUT!",
    count > 4 ? `K × ${count}` : Array(count).fill("K").join("  "),
  ],
};

/** Old saves know the score but not how it came about; better to leave that out than show noughts. */
const knowsHow = ({ stats, score }: ScoreboardFeed): boolean =>
  stats !== undefined &&
  stats.runs.every((line, team) => line.reduce((a, b) => a + b, 0) === score[team]);

/** Runs a side scored in an inning, "X" for one the winners did not need, null before it begins. */
export const inningCell = (feed: ScoreboardFeed, team: number, n: number): string | null => {
  const { stats, inning, half, score } = feed;
  if (!stats || !knowsHow(feed)) return null;
  if (n > inning || (n === inning && team > half)) return null;
  const runs = stats.runs[team]![n - 1] ?? 0;
  // The home side can only win in its last inning by scoring in it.
  if (stats.final && team === 1 && n === inning && score[1] > score[0] && !runs) return "X";
  return String(runs);
};

/** Pages that keep moving while they are up. */
export const isLively = (page: Page): boolean =>
  ["shout", "noise", "show", "commercial"].includes(page.kind);

export const drawPage = (g: Ink, page: Page, context: PageContext): void => {
  switch (page.kind) {
    case "welcome":
      return welcomePage(g, context);
    case "batter":
      return batterPage(g, context);
    case "break":
      return scorePage(g, context, breakTitle(context.feed));
    case "final":
      return scorePage(g, context, "FINAL");
    case "show": {
      const { teams, park, t } = context;
      const { primary, secondary, abbreviation } = teams[1];
      return drawShow(g, {
        ...SCREEN,
        time: t,
        duration: page.seconds,
        seed: page.seed,
        park,
        home: abbreviation,
        colors: [primary, secondary],
      });
    }
    case "commercial":
      return drawCommercial(g, page.sponsor, {
        ...SCREEN,
        time: context.t,
        beats: context.still ? UNASKED : page.beats,
      });
    case "noise":
      // Counts of eight, so the words change over with the beat.
      return party(g, context, context.t % 3.2 < 1.6 ? ["MAKE SOME", "NOISE!"] : ["LOUDER!"], 2.5);
    case "shout":
      return party(g, context, SHOUTS[page.shout](page.count, context.teams[1].abbreviation), 2);
  }
};

const LAMPS: readonly [string, "balls" | "strikes" | "outs", number, string][] = [
  ["B", "balls", 3, "#5fd068"],
  ["S", "strikes", 2, "#ffc53d"],
  ["O", "outs", 2, "#ff5e4d"],
];

/** Runs by inning, runs, hits and the count. */
export const drawStrip = (g: Ink, feed: ScoreboardFeed, teams: Teams, between: boolean): void => {
  const { stats, inning, half } = feed;
  g.fillStyle = "#07100d";
  g.fillRect(0, 0, STRIP.width, STRIP.height);
  const first = Math.max(1, inning - INNINGS + 1);
  const column = (i: number): number => 200 + i * 48;
  const head = { size: 26, color: "#8fa79b", align: "center", weight: 700 } as const;
  for (let i = 0; i < INNINGS; i++) write(g, String(first + i), column(i), 20, head);
  write(g, "R", 664, 20, head);
  write(g, "H", 734, 20, head);
  teams.forEach((team, i) => {
    const y = 60 + i * 54;
    g.fillStyle = underPaleInk(team.primary);
    g.fillRect(8, y - 24, 140, 48);
    write(g, team.abbreviation, 78, y + 2, { size: 40, room: 124, align: "center" });
    for (let k = 0; k < INNINGS; k++) {
      const n = first + k;
      const runs = inningCell(feed, i, n);
      const batting = n === inning && i === half && !stats?.final;
      if (runs === null || (batting && between)) continue;
      const color = batting ? "#ffe08a" : "#ffffff";
      write(g, runs, column(k), y + 2, { size: 38, align: "center", color });
    }
    write(g, String(feed.score[i]), 664, y + 2, { size: 46, align: "center", color: "#ffe08a" });
    if (stats && knowsHow(feed))
      write(g, String(stats.hits[i]), 734, y + 2, { size: 42, align: "center" });
  });
  LAMPS.forEach(([label, key, count, color], i) => {
    const y = 27 + i * 45;
    write(g, label, 812, y + 1, { size: 36, align: "center" });
    for (let k = 0; k < count; k++) {
      g.beginPath();
      g.arc(866 + k * 52, y, 17, 0, Math.PI * 2);
      g.fillStyle = k < feed[key] ? color : "#26332e";
      g.fill();
    }
  });
};
