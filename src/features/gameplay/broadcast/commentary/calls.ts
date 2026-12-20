import { getSubstitutionRole } from "@feat/gameplay/context/substitutionRole";

import { type Facts, number, ordinal } from "./facts";

const start = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Only use location, contact and delivery details actually known to the engine. */
export function playByPlay(facts: Facts, radio = false, liveField = false): string {
  const { before, after, batter, outcome, pick, runs, player, team, fielding, batting, full } =
    facts;
  const hitter = start(batter);
  const opening = !before.balls && !before.strikes;
  const pitch = ("pitchType" in outcome && outcome.pitchType) || "pitch";
  const count = full
    ? "Full count."
    : `${after.balls ? start(number(after.balls)) : "Oh"} and ${after.strikes ? number(after.strikes) : "oh"}.`;
  // Keep the scoring call short enough for the score update that follows.
  if (runs && ["single", "double", "triple", "fielder-choice"].includes(outcome.kind)) {
    const result =
      outcome.kind === "fielder-choice"
        ? "Fielder's choice."
        : outcome.kind === "single" && outcome.bunt
          ? "Bunt single!"
          : `${hitter} ${outcome.kind}s!`;
    // On radio the score is part of this turn. Keep the hitter on
    // single-run plays. Call multiple runners home in one short clause
    // without inferring an RBI from the scoreboard.
    if (radio && outcome.kind !== "fielder-choice") {
      if (runs === 1) return result;
      const hit = outcome.kind === "single" && outcome.bunt ? "bunt single" : outcome.kind;
      return `${start(number(runs))} score on a ${hit}!`;
    }
    return `${result} ${runs === 1 ? "A run scores!" : start(number(runs)) + " runs score!"}`;
  }
  switch (outcome.kind) {
    case "ball":
      return pick(
        `The ${pitch} misses. ${count}`,
        `That misses. ${count}`,
        opening ? `${hitter} takes a ball. ${count}` : `Taken for a ball. ${count}`,
      );
    case "called-strike":
      return pick(
        `Called strike ${number(after.strikes)}. ${count}`,
        `${start(pitch)} for a strike. ${count}`,
        opening ? `${hitter} takes a strike. ${count}` : `Takes it for a strike. ${count}`,
      );
    case "swinging-strike":
      return pick(
        `Swing and a miss. ${count}`,
        opening
          ? `${hitter} swings through the ${pitch}. ${count}`
          : `Swung on and missed. ${count}`,
        `The ${pitch} gets a swing and a miss. ${count}`,
      );
    case "foul":
      if (radio && before.strikes === 2)
        return pick(
          `Fouled off. Still ${count.toLowerCase()}`,
          `Foul ball. ${count}`,
          `Fouled away. ${count}`,
        );
      return before.strikes === 2
        ? pick(
            "Stays alive with a foul.",
            `Fouled away. Still ${count.toLowerCase()}`,
            "A foul. Another pitch coming up.",
            `Spoils the ${pitch}. Still two strikes.`,
            "Foul ball. Still two strikes.",
          )
        : pick(
            `Fouled away. ${count}`,
            `Foul ball. ${count}`,
            opening
              ? `${hitter} fouls off the ${pitch}. ${count}`
              : `Fouls off the ${pitch}. ${count}`,
          );
    case "strikeout":
      return outcome.swung
        ? pick(
            `Strike three swinging! ${hitter} is out.`,
            `${hitter} swings through strike three!`,
            `Swing and a miss! Strike three on the ${pitch}.`,
          )
        : pick(
            `Called strike three on ${batter}!`,
            `${hitter} goes down looking.`,
            `Strike three called. ${hitter} is out.`,
          );
    case "walk":
      if (outcome.intentional) return `An intentional walk for ${batter}.`;
      if (runs) return "Ball four! That forces in a run.";
      return pick(
        `Ball four. ${hitter} takes first.`,
        `A walk for ${batter}.`,
        `${hitter} draws a walk.`,
      );
    case "single":
      if (outcome.bunt) return `${hitter} beats out the bunt!`;
      return pick(
        `A base hit for ${batter}!`,
        `${hitter} singles.`,
        `That's a single for ${batter}.`,
        outcome.contact === "line"
          ? `${hitter} lines a single!`
          : `A single off the bat of ${batter}.`,
      );
    case "double":
      return pick(
        `${hitter} is in at second with a double!`,
        `A double for ${batter}!`,
        `Extra bases for ${batter}. A double!`,
      );
    case "triple":
      return pick(
        `All the way to third! A triple for ${batter}!`,
        `${hitter} has a three-base hit!`,
      );
    case "home-run": {
      const homer =
        ["home run", "solo shot", "two-run homer", "three-run homer", "grand slam"][runs] ??
        "home run";
      return pick(
        `Gone! A ${homer} for ${batter}!`,
        `${hitter} hits a ${homer}!`,
        `Out of here! A ${homer} for ${batter}!`,
      );
    }
    case "groundout":
      if (outcome.sacrificeBunt) return `A sacrifice bunt by ${batter}.`;
      // With no earlier count to introduce the hitter, keep the name and
      // result in one short phrase so a live radio read can make the reveal.
      if (radio && opening && !runs && !after.gameOver)
        return pick(`${hitter} grounds out.`, `Groundout for ${batter}.`);
      return pick(
        `${hitter} grounds out.`,
        `Ground ball. They retire ${batter} at first.`,
        `On the ground, and ${batter} is out.`,
      );
    case "flyout":
      if (outcome.bunt) return `${hitter} pops up the bunt. Caught!`;
      if (runs && after.outLog.length > before.outLog.length && after.outLog.at(-1)?.isSacFly)
        return radio
          ? `Sacrifice fly by ${batter}!`
          : `Sacrifice fly! ${hitter} brings the run home.`;
      // On a first-pitch out there may never have been a count or a
      // walk-up on radio. Identify the hitter while calling the result.
      if (radio && opening) {
        if (outcome.contact === "pop") return `${hitter} pops out.`;
        if (outcome.contact === "line") return `${hitter} lines out.`;
        if (outcome.contact === "deep") return `Deep fly by ${batter}, caught!`;
        return `${hitter} flies out.`;
      }
      if (outcome.contact === "pop") return pick("Popped up, and caught.", `${hitter} pops out.`);
      if (outcome.contact === "line") return pick("Line drive, caught!", `${hitter} lines out.`);
      if (outcome.contact === "deep")
        return liveField && !radio
          ? pick("And it's caught!", "And the catch is made.", "Caught for the out.")
          : "A deep fly, but it's caught!";
      return pick(`${hitter} flies out.`, "Fly ball, and the catch is made.");
    case "double-play":
      if (radio && opening) return `${hitter} grounds into a double play!`;
      return pick(
        "Ground ball. They turn two!",
        `${hitter} grounds into a double play!`,
        "One at second, two at first!",
      );
    case "fielder-choice":
      return outcome.forceBase
        ? `Out at ${ordinal(outcome.forceBase)}. ${hitter} reaches on a fielder's choice.`
        : `Fielder's choice. ${hitter} is safe.`;
    case "steal":
    case "caught-stealing": {
      const id = before.baseRunnerIds[outcome.targetBase - 2];
      const runner = (id && player(batting, id)) || "the runner";
      const target = ordinal(outcome.targetBase);
      return outcome.kind === "steal"
        ? `${start(runner)} steals ${target}!`
        : `${start(runner)} is caught stealing ${target}!`;
    }
    case "shift":
      return outcome.shifted
        ? `${team(fielding)} put on the shift.`
        : `${team(fielding)} return to their usual alignment.`;
    case "substitution": {
      const incoming = player(outcome.team, outcome.playerInId);
      const outgoing = player(outcome.team, outcome.playerOutId);
      const role = getSubstitutionRole(outcome, before, after);
      if (role === "pitcher") {
        if (!incoming) return `A pitching change for ${team(outcome.team)}.`;
        const uniform = facts.jersey(outcome.team, outcome.playerInId);
        // No generated handedness or inferred uniform numbers in introductions.
        const arm = after.handednessByTeam[outcome.team]?.[outcome.playerInId];
        const hand = arm === "L" ? "left-hander" : arm === "R" ? "right-hander" : undefined;
        if (hand || uniform) {
          const replacement = [hand, incoming].filter(Boolean).join(" ");
          return `In relief, ${replacement}${uniform ? `, ${uniform}` : ""}.`;
        }
        return `${start(incoming)} takes the mound for ${team(outcome.team)}.`;
      }
      if (incoming && outgoing && role === "runner")
        return `${start(incoming)} comes in to run for ${outgoing}.`;
      if (incoming && outgoing && role === "batter")
        return `${start(incoming)} will pinch hit for ${outgoing}.`;
      if (incoming && role === "defense") {
        const position = facts.position(outcome.team, outcome.playerInId, after);
        const roleName =
          position && position !== "designated hitter" ? `as the ${position}` : "on defense";
        return outgoing
          ? `${start(incoming)} replaces ${outgoing} ${roleName}.`
          : `${start(incoming)} comes in ${roleName}.`;
      }
      return incoming && outgoing
        ? `${start(incoming)} replaces ${outgoing} in the lineup.`
        : `A lineup change for ${team(outcome.team)}.`;
    }
  }
}
