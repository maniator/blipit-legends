import type { Announcer } from "../../types";

/**
 * How a series and a title are won, as written for Walt and Jim in
 * "Playoffs and finals". A clip is found by its words, so they are never changed here.
 */

export type Talk = readonly (readonly [by: Announcer, words: string])[];

export interface Ending {
  /** Walt, as it happens. `{lastPlay}` names the out and `{next}` where the winners go. */
  call: string;
  /** What the two say once the crowd has had its moment. */
  talk: Talk;
}

/** Whichever can be said: teams of one's own have no recorded name. */
export const WHO_WINS = {
  named: "{winner} win{winner:s} it!",
  home: "The home team wins it!",
  away: "The visitors win it!",
} as const;

export const GOES_TO = {
  final: "They're going to the final!",
  league_final: "They're going to the league final!",
} as const;

export type LastPlay = "ground" | "line" | "double" | "tag" | "first";
export const LAST_PLAY: Record<LastPlay, string> = {
  ground: "Ground ball, and the throw is in time!",
  line: "Line drive, and it's caught!",
  double: "Double play!",
  tag: "Tagged out!",
  first: "Out at first!",
};

export const SERIES_WON: Record<"strikeout" | "out" | "atBat", readonly Ending[]> = {
  strikeout: [
    {
      call: "Strike three, and that's the series! {who} {next}",
      talk: [["color", "I threw my mask in the air after one of those. Never found it."]],
    },
  ],
  out: [
    {
      call: "That's the last out, and that's the series! {who} {next}",
      talk: [["color", "Look at them jump. I can hear my knees."]],
    },
  ],
  atBat: [
    {
      call: "The run scores, and that's the series! {who} {next}",
      talk: [["color", "Somebody go see about the other catcher."]],
    },
  ],
};

export const TITLE_WON: Record<
  "strikeout" | "fly" | "atBat" | "close" | "easy",
  readonly Ending[]
> = {
  strikeout: [
    {
      call: "Strike three! That is the title! {who}",
      talk: [
        ["color", "Go ask the catcher for that ball."],
        ["play_by_play", "Would you hand it over?"],
        ["color", "I'd have to be asleep."],
      ],
    },
  ],
  fly: [
    {
      call: "It's up, and it's caught! That's the title! {who}",
      talk: [
        ["color", "That ball was up there a month."],
        ["play_by_play", "You've got hold of my sleeve."],
        ["color", "I'm keeping it."],
      ],
    },
  ],
  atBat: [
    {
      call: "The run is in! They've won the title! {who}",
      talk: [
        ["color", "Tell me somebody touched the plate."],
        ["play_by_play", "Everybody's touching the plate, Jim."],
        ["color", "Then it counts."],
      ],
    },
  ],
  close: [
    {
      call: "{lastPlay} That's the last out! {who} And they are the champions!",
      talk: [
        ["color", "Walt?"],
        ["play_by_play", "Nothing to add."],
        ["color", "Dot, write that down."],
      ],
    },
  ],
  easy: [
    {
      call: "{lastPlay} That's the title! {who}",
      talk: [
        ["color", "We've known that a while."],
        ["play_by_play", "It's different out loud."],
      ],
    },
    {
      call: "{lastPlay} That's the title! {who}",
      talk: [
        ["color", "I was never nervous. Not with that lead."],
        ["play_by_play", "You've chewed up my pencil."],
      ],
    },
  ],
};

/** A word for the team that lost, before the goodbye. */
export const FOR_THE_LOSERS: Record<"series" | "title", readonly Talk[]> = {
  series: [
    [
      ["play_by_play", "There's another clubhouse down there, Jim."],
      ["color", "They'll sit a while with their spikes on. Let them."],
    ],
    [
      ["color", "When we lost the last one, I'd leave something in my locker."],
      ["play_by_play", "On purpose?"],
      ["color", "So I'd have to come back for it."],
    ],
    [
      ["color", "Somebody over there is already working on next time."],
      ["play_by_play", "Already?"],
      ["color", "There's always one. I roomed with him."],
    ],
  ],
  title: [
    [
      ["play_by_play", "What would you say to the other club?"],
      ["color", "Not a word. I'd carry a bag."],
    ],
    [
      ["play_by_play", "It takes two teams to have a final."],
      ["color", "I'd have been glad to be either one."],
    ],
    [
      ["color", "I'd go undo that catcher's shin guards. Your fingers quit."],
      ["play_by_play", "Did somebody ever do yours?"],
      ["color", "The other catcher."],
    ],
    [
      ["play_by_play", "What do you tell the team that lost the final?"],
      ["color", "That every other team was home, listening to them."],
    ],
  ],
};
