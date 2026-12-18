import { prepareNeuralLine } from "./neural";
import { currentPairing, personalities } from "./personalities";
import type { Role } from "./types";
import { availableClip, getBoothStatus } from "./voiceBank";

export type Break = "pregame" | "stretch" | "extras" | "bullpen" | "middle";

function line(role: Role, text: string, take?: string) {
  const clip = take ? availableClip(take) : undefined;
  return { role, text, clip, energy: "normal" as const };
}

/** These exchanges stay in the break that prompted them. A solo lead
 * never asks a question nobody can answer. */
export function intermission(kind: Break, duo: boolean) {
  const { lead, analyst } = personalities[currentPairing()];
  const alternate = currentPairing() === "alternate";
  const solo = {
    pregame: line("lead", `Welcome to the ballpark. I'm ${lead}.`, "pregame"),
    stretch: line("lead", "Time to get up and stretch. It's the middle of the seventh.", "stretch"),
    extras: line("lead", "Nine innings weren't enough. We're headed to extras!", "extras"),
  };
  if (!duo) return kind === "bullpen" || kind === "middle" ? [] : [solo[kind]];
  switch (kind) {
    case "pregame":
      return [
        line(
          "lead",
          alternate
            ? `${lead} alongside ${analyst}. Welcome in!`
            : `Welcome in! I'm ${lead} with ${analyst}.`,
          "grant",
        ),
        line(
          "analyst",
          alternate ? "Let's play, Miles." : "Good to be here, Grant. Let's play some ball.",
          "tess",
        ),
      ];
    case "stretch":
      return [
        line(
          "lead",
          alternate
            ? "Seventh inning stretch. Got your singing voice, Dana?"
            : "Seventh inning stretch. Getting up, Tess?",
          "stretchTalk",
        ),
        line(
          "analyst",
          alternate
            ? "You can have the solo. I'll keep score."
            : "Already up. You're the one glued to the scorecard.",
          "sitTight",
        ),
      ];
    case "extras":
      return [
        line(
          "lead",
          alternate
            ? "Extra innings. Ready for another round?"
            : "Extra innings. How's the coffee?",
          "extraTalk",
        ),
        line(
          "analyst",
          alternate
            ? "Wouldn't miss it, Miles."
            : "It was fresh in the first. That's all I'll say.",
          "oldCoffee",
        ),
      ];
    case "bullpen":
      return [
        line(
          "lead",
          alternate ? "A new arm. What are you watching?" : "A fresh arm. What are you watching?",
          "freshTalk",
        ),
        line(
          "analyst",
          alternate
            ? "I watch the glove. Does the catcher have to move it?"
            : "First pitch command. Can you get ahead right away?",
          "freshAnswer",
        ),
      ];
    case "middle":
      return [
        line(
          "lead",
          alternate
            ? "Second time through. Any adjustments?"
            : "Second look at a pitcher. What changes for you?",
        ),
        line(
          "analyst",
          alternate
            ? "I'd look for a pattern on the first pitch."
            : "I'd watch for the pitch that got me last time.",
        ),
      ];
  }
}

export function prepareOpening(kind: Break = "pregame") {
  // The opening uses the recorded hosts when ready. Give the worker that
  // time to prepare the actual leadoff hitter for the park PA.
  if (kind === "pregame" && getBoothStatus() === "ready") return () => {};
  const release = intermission(kind, true).map(prepareNeuralLine);
  return () => release.forEach((cancel) => cancel());
}
