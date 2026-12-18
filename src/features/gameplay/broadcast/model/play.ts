import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import { Hit } from "@shared/constants/hitTypes";

import type { BroadcastPlay, BroadcastSnapshot, PlayKind } from "./types";

const HIT_KINDS: Record<Hit, PlayKind> = {
  [Hit.Single]: "single",
  [Hit.Double]: "double",
  [Hit.Triple]: "triple",
  [Hit.Homerun]: "home-run",
  [Hit.Walk]: "walk",
};

/**
 * Structured hit logs carry authoritative hit/walk data but not pitch or non-hit descriptors.
 * Existing English play-by-play calls fill that gap. Keep matching local and conservative:
 * an unfamiliar call must not invent an out, catch, or runner advancement.
 */
function classifyPlay(before: BroadcastSnapshot, after: BroadcastSnapshot, text: string): PlayKind {
  if (after.playCount === before.playCount + 1 && after.latestHit) {
    return HIT_KINDS[after.latestHit.event] ?? "other";
  }
  // Strip the known pitch descriptors and only match the starts of engine-generated
  // calls: a custom team name could itself contain words like "double play".
  const calls = text
    .split("\n")
    .map((line) => line.replace(/^(fastball|curveball|slider|changeup) — /, ""));
  if (calls.some((line) => line === "caught stealing!")) return "caught-stealing";
  if (calls.some((line) => line === "safe! steal successful!")) return "steal";
  if (calls.some((line) => /^ground ball to the infield — double play!$/.test(line)))
    return "double-play";
  if (calls.some((line) => /^(ground ball to the infield — )?fielder's choice[.!]/.test(line)))
    return "fielder-choice";
  if (
    calls.some((line) =>
      /^(sacrifice bunt!|ground ball to the infield — out at first\.)/.test(line),
    )
  )
    return "groundout";
  if (
    calls.some((line) =>
      /^(fly ball — caught|long fly ball — hauled|popped it up|bunt popped up|line drive — snagged)/.test(
        line,
      ),
    )
  )
    return "flyout";
  if (calls.some((line) => /^foul ball —/.test(line))) return "foul";
  if (calls.some((line) => /^(called strike|swing and a miss — strike) three!/.test(line)))
    return "strikeout";
  if (calls.some((line) => /^called strike [12]\./.test(line))) return "called-strike";
  if (calls.some((line) => /^swing and a miss — strike [12]\./.test(line)))
    return "swinging-strike";
  if (calls.some((line) => /^ball [123]\.$/.test(line))) return "ball";
  // Avoid inferring what happened when an unknown event moves the count.
  return "other";
}

function freshAnnouncementText(before: BroadcastSnapshot, after: BroadcastSnapshot): string | null {
  const delta = after.logCount - before.logCount;
  if (delta < 1 || delta > after.log.length) return null;
  // Check shared suffix. A reset or unrelated save must not replay stale log entries.
  if (before.log.length > 0 && after.log.length > delta && after.log[delta] !== before.log[0])
    return null;
  // Keep lines separate; the pitch label is always attached to the same announcement.
  return after.log.slice(0, delta).reverse().join("\n").toLowerCase();
}

/** Latest-only visual event. Restoration, jumps, and unknown discontinuities settle immediately. */
export function deriveBroadcastPlay(
  before: BroadcastSnapshot | null,
  after: BroadcastSnapshot,
): BroadcastPlay | null {
  if (
    !before ||
    before.gameId !== after.gameId ||
    before.teams.some((team, i) => team !== after.teams[i]) ||
    before.gameOver ||
    after.playCount < before.playCount
  )
    return null;

  const step = after.pitchKey - before.pitchKey;
  if (step < 0 || step > 2) return null;
  const text = freshAnnouncementText(before, after);
  if (!text) return null;
  // The existing playerBall -> hitBall(Hit.Walk) path increments pitchKey twice
  // for ball four. Only accept that exact authoritative event, not two batched pitches.
  if (
    step === 2 &&
    !(
      before.balls === 3 &&
      after.playCount === before.playCount + 1 &&
      after.latestHit?.event === Hit.Walk &&
      /(?:^|\n)(?:(?:fastball|curveball|slider|changeup) — )?ball four — take your base!/.test(text)
    )
  )
    return null;

  let kind: PlayKind;
  if (step === 0) {
    if (
      before.defensiveShift !== after.defensiveShift &&
      /defensive shift deployed|normal alignment restored/.test(text)
    )
      kind = "shift";
    else if (
      /\bin for\b|now pitching/.test(text) &&
      before.players.some((player) => !after.players.some((next) => next.id === player.id))
    )
      kind = "substitution";
    else return null;
  } else {
    kind = classifyPlay(before, after, text);
  }

  const pitchType = text.match(/(?:^|\n)(fastball|curveball|slider|changeup)\s+—/)?.[1] as
    | PitchType
    | undefined;
  const contact = /(?:^|\n)(?:popped it up|bunt popped up)/.test(text)
    ? "pop"
    : /ground|bunt|tapper/.test(text)
      ? "ground"
      : /warning track|deep drive/.test(text) || kind === "home-run"
        ? "deep"
        : /line drive|lines it/.test(text)
          ? "line"
          : "fly";

  return {
    eventKey: `${after.gameId ?? after.teams.join(":")}:${after.pitchKey}:${after.logCount}`,
    before,
    after,
    kind,
    pitchType,
    contact,
    swung:
      text.includes("swing and a miss") ||
      [
        "foul",
        "single",
        "double",
        "triple",
        "home-run",
        "groundout",
        "flyout",
        "double-play",
        "fielder-choice",
      ].includes(kind),
    halfChanged: before.inning !== after.inning || before.atBat !== after.atBat,
    walkOff: !before.gameOver && after.gameOver && /(?:^|\n)walk-off!/.test(text),
    intentionalWalk: kind === "walk" && text.includes("intentional walk"),
    stealBase: text.includes("steal attempt from 1st")
      ? 2
      : text.includes("steal attempt from 2nd")
        ? 3
        : undefined,
  };
}

/** At Fast/Instant the renderer settles with the latest state and builds no animation queue. */
export const broadcastPlayDuration = (speed: number): number =>
  speed <= 150 || !Number.isFinite(speed) ? 0 : Math.min(speed * 0.96, 4200);
