import type { Book, Game } from "../contract";

const sum = (numbers: readonly number[]): number => numbers.reduce((a, b) => a + b, 0);

/** Everything about a finished game that can't be right. Empty when all is well. */
export const problemsIn = (game: Game, book: Book): string[] => {
  const found: string[] = [];
  const want = (ok: boolean, what: string) => {
    if (!ok) found.push(what);
  };
  const { now } = game;
  want(game.phase.at === "final" && book.over, "not over");
  want(now.score[0] !== now.score[1], "a tie");
  for (const side of [0, 1] as const) {
    const team = book.teams[side];
    const other = book.teams[side === 0 ? 1 : 0];
    const batters = Object.values(team.batters);
    const pitchers = Object.values(other.pitchers);
    want(team.runs === now.score[side], "book and score differ");
    want(sum(team.line) === team.runs, "line score doesn't add up");
    want(sum(batters.map((b) => b.r)) === team.runs, "batters' runs don't add up");
    want(sum(pitchers.map((p) => p.r)) === team.runs, "pitchers' runs don't add up");
    want(sum(batters.map((b) => b.h)) === team.hits, "hits don't add up");
    want(sum(batters.map((b) => b.pa)) === sum(pitchers.map((p) => p.bf)), "batters faced differ");
    const outs = sum(pitchers.map((p) => p.outs));
    want(
      sum(Object.values(other.fielders).map((f) => f.putouts)) === outs,
      "putouts and outs differ",
    );
    want(book.now.left >= 0 && team.leftOnBase <= 3 * book.innings, "too many left on base");
    want(sum(batters.map((b) => b.rbi)) <= team.runs, "more batted in than scored");
    want(
      pitchers.every((p) => p.er <= p.r),
      "more earned runs than runs",
    );
    want(
      other.mound.every((id) => other.pitchers[id]) && other.mound.length === pitchers.length,
      "a pitcher is missing",
    );
    want(
      pitchers.every((p) => p.strikes <= p.pitches),
      "more strikes than pitches",
    );
    const { batting, fielders, used } = now.teams[side];
    want(new Set(batting).size === 9, "someone bats twice");
    want(new Set(Object.values(fielders)).size === 9, "someone plays two spots");
    want(
      ![...batting, ...Object.values(fielders)].some((id) => used.includes(id)),
      "someone came back",
    );
  }
  const decisions = [0, 1].flatMap((side) =>
    Object.values(book.teams[side]!.pitchers).map((p) => p.decision),
  );
  want(decisions.filter((d) => d === "win").length === 1, "not one winning pitcher");
  want(decisions.filter((d) => d === "loss").length === 1, "not one losing pitcher");
  want(decisions.filter((d) => d === "save").length <= 1, "two saves");
  return found;
};
