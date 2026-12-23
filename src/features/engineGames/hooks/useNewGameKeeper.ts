import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import type { GameKeeper, GameLabels, OpenedGame } from "@feat/gameplay/context/newEngine";
import {
  goOn,
  NewEngineContext,
  NewEngineGameContext,
  type NewGame,
  showNewGame,
} from "@feat/gameplay/context/newEngine";
import { writeSeasonGameProgress } from "@feat/leagues/storage/seasonGameProgress";
import { keepLeftGame, type LeftGame } from "@feat/saves/storage/leftGame";
import { keepGameWhenAsked } from "@shared/utils/keepGame";

import type { GameSaveSetup, SaveRecord } from "@storage/types";

/** What stays the same for as long as a game lasts. */
export type GameName = Omit<GameLabels, "setup"> & Pick<GameSaveSetup, "seasonGameId">;

export type NotOpened = Extract<OpenedGame, { ok: false }>["why"] | "no engine";

/** Its save was deleted here or in another tab, or writing it failed. */
export type NotSaved = "deleted" | "failed";

export interface NewGameKeeper {
  /** Stores the game that the new engine has just started. */
  begin: (name: GameName) => void;
  /**
   * Opens a stored game and puts it on screen in the place of the one that is there. That one
   * stays when it fails. Returns null when another game was picked meanwhile.
   *
   * @param onLeaving Called while the game before is still on screen, just before it goes.
   */
  open: (
    save: Pick<SaveRecord, "id"> & Partial<LeftGame>,
    onLeaving?: () => void,
  ) => Promise<Extract<OpenedGame, { ok: true }> | { ok: false; why: NotOpened } | null>;
  /** Stores what is left of the game on screen and lets go of it. */
  leave: () => void;
  /** Stores the game now. Returns its id, or null when that failed. */
  saveNow: () => Promise<string | null>;
  /**
   * What keeps the game on screen. Counting a result holds on to it, because another game may be
   * on screen by the time that is done.
   */
  current: () => GameKeeper | null;
  /** Why the game on screen isn't stored at the moment, or null while it is. */
  notSaved: NotSaved | null;
}

/**
 * Keeps a game on the new engine stored while it is on screen: after every pitch, with every
 * answer before its result shows, and at the exact position when the page goes away.
 */
export const useNewGameKeeper = (
  management: Omit<GameSaveSetup, "homeTeam" | "awayTeam">,
): NewGameKeeper => {
  const engine = React.useContext(NewEngineContext);
  const game = React.useContext(NewEngineGameContext);
  const { dispatch } = useGameContext();
  const [notSaved, setNotSaved] = React.useState<NotSaved | null>(null);
  const keeperRef = React.useRef<GameKeeper | null>(null);
  const nameRef = React.useRef<GameName>({ name: "", seed: "0", createdAt: 0 });
  const opening = React.useRef(0);

  const gameRef = React.useRef(game);
  gameRef.current = game;
  const managementRef = React.useRef(management);
  managementRef.current = management;

  const labelsOf = React.useCallback(({ view }: NewGame): GameLabels => {
    const [awayTeam, homeTeam] = view.teams;
    const { seasonGameId, ...name } = nameRef.current;
    const setup = { ...managementRef.current, awayTeam, homeTeam };
    return { ...name, setup: seasonGameId ? { ...setup, seasonGameId } : setup };
  }, []);
  /** Between two games the keeper may be of the other one. */
  const keeperOf = React.useCallback(({ view }: NewGame): GameKeeper | null => {
    const keeper = keeperRef.current;
    return keeper?.id === view.gameInstanceId ? keeper : null;
  }, []);

  /** Notes where the game stands in the browser's own storage, which is written at once. */
  const notePosition = React.useCallback(
    (now: NewGame): boolean | void => {
      const position = keeperOf(now)?.position(now, labelsOf(now));
      if (!position) return;
      const { seasonGameId } = position.setup;
      if (seasonGameId) {
        const setup = { ...position.setup, seasonGameId };
        return writeSeasonGameProgress({ ...position, setup });
      }
      return keepLeftGame(position);
    },
    [keeperOf, labelsOf],
  );

  // The season's pages go by this note, so a league game that was begun always has one.
  const notedHalf = React.useRef("");
  React.useEffect(() => {
    if (!game || !nameRef.current.seasonGameId) return;
    const { gameInstanceId, inning, atBat } = game.view;
    const half = `${gameInstanceId}:${inning}:${atBat}`;
    if (half === notedHalf.current || !keeperOf(game)) return;
    notedHalf.current = half;
    notePosition(game);
  }, [game, keeperOf, notePosition]);

  React.useEffect(() => {
    if (!game) return;
    const keeper = keeperOf(game);
    keeper?.keep(game, labelsOf(game));
    if (!game.answered) return;
    // Stored before its result shows, so that closing the app is no way to try again.
    let isOver = false;
    void Promise.resolve(keeper?.flush()).then(() => {
      if (!isOver) dispatch(goOn());
    });
    return () => {
      isOver = true;
    };
  }, [game, dispatch, keeperOf, labelsOf]);

  React.useEffect(() => {
    const keepPosition = () => {
      const now = gameRef.current;
      const keeper = now && keeperOf(now);
      if (!keeper) return;
      notePosition(now);
      void keeper.flush();
    };
    const keepWhenAsked = async () => {
      const now = gameRef.current;
      if (!now || now.view.gameOver) return;
      const keeper = keeperOf(now);
      // Its save was deleted, or never came about.
      if (!keeper || keeper.isGone()) return false;
      const isNoted = notePosition(now);
      const isStored = await keeper.flush();
      // Either of the two brings the game back at this pitch.
      return isNoted || isStored;
    };
    const latestOpening = opening;
    const keepIfHidden = () => {
      if (document.visibilityState === "hidden") keepPosition();
    };
    window.addEventListener("pagehide", keepPosition);
    const stopKeeping = keepGameWhenAsked(keepWhenAsked);
    document.addEventListener("visibilitychange", keepIfHidden);
    return () => {
      window.removeEventListener("pagehide", keepPosition);
      stopKeeping();
      document.removeEventListener("visibilitychange", keepIfHidden);
      keepPosition();
      latestOpening.current++;
      void keeperRef.current?.stop();
      keeperRef.current = null;
    };
  }, [keeperOf, notePosition]);

  const actions = React.useMemo<Omit<NewGameKeeper, "notSaved">>(() => {
    /** The last write of a game that was left must not say anything about the next one. */
    const tellFor = (id?: string) => (works: boolean) => {
      const keeper = keeperRef.current;
      if (keeper && keeper.id !== id) return;
      setNotSaved(works ? null : keeper?.isGone() ? "deleted" : "failed");
    };
    const leave = () => {
      opening.current++;
      void keeperRef.current?.stop();
      keeperRef.current = null;
      setNotSaved(null);
    };
    const start = (now: NewGame) => {
      setNotSaved(null);
      keeperRef.current =
        engine?.begin(now, labelsOf(now), tellFor(now.view.gameInstanceId)) ?? null;
      if (nameRef.current.seasonGameId) notePosition(now);
    };
    return {
      begin: (name) => {
        const now = gameRef.current;
        if (!now) return;
        leave();
        nameRef.current = name;
        start(now);
      },
      open: async (save, onLeaving) => {
        if (!engine) return { ok: false, why: "no engine" };
        const turn = ++opening.current;
        // The same game again, as it was last stored or as a file has just put it there.
        const same = keeperRef.current?.id === save.id ? keeperRef.current : null;
        if (same) {
          await same.drop();
          if (keeperRef.current === same) keeperRef.current = null;
        }
        const opened = await engine.open(save, tellFor(save.id));
        if (turn !== opening.current) {
          if (opened.ok) void opened.keeper.drop();
          return null;
        }
        if (!opened.ok) {
          // The game on screen was this one, and nothing stores it any more.
          if (gameRef.current && !keeperRef.current) setNotSaved("failed");
          return opened;
        }
        onLeaving?.();
        leave();
        keeperRef.current = opened.keeper;
        const { setup, ...name } = opened.labels;
        nameRef.current = { ...name, seasonGameId: setup.seasonGameId };
        dispatch(showNewGame(opened.game));
        return opened;
      },
      leave,
      saveNow: async () => {
        const now = gameRef.current;
        const keeper = now && keeperOf(now);
        if (!keeper) return null;
        keeper.keep(now, labelsOf(now));
        const isStored = await keeper.flush();
        // Nothing may have been left to write, which doesn't show that the save was deleted.
        if (await keeper.exists().catch(() => true)) return isStored ? keeper.id : null;
        await keeper.drop();
        const latest = gameRef.current;
        if (keeperRef.current !== keeper || !latest) return null;
        start(latest);
        return (await keeperRef.current?.flush()) ? keeper.id : null;
      },
      current: () => keeperRef.current,
    };
  }, [engine, dispatch, keeperOf, labelsOf, notePosition]);

  return { ...actions, notSaved };
};
