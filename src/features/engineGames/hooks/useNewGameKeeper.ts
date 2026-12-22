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
import { keepLeftGame, type LeftGame } from "@feat/saves/storage/leftGame";

import type { GameSaveSetup, SaveRecord } from "@storage/types";

/** What stays the same for as long as a game lasts. */
export type GameName = Omit<GameLabels, "setup">;

export type NotOpened = Extract<OpenedGame, { ok: false }>["why"] | "no engine";

export interface NewGameKeeper {
  /** Stores the game that the new engine has just started. */
  begin: (name: GameName) => void;
  /**
   * Opens a stored game and puts it on screen in the place of the one that is there. That one
   * stays when it fails. Returns null when another game was picked meanwhile.
   */
  open: (
    save: Pick<SaveRecord, "id"> & Partial<LeftGame>,
  ) => Promise<Extract<OpenedGame, { ok: true }> | { ok: false; why: NotOpened } | null>;
  /** Stores what is left of the game on screen and lets go of it. */
  leave: () => void;
  /** Stores the game now. Returns its id, or null when that failed. */
  saveNow: () => Promise<string | null>;
  /** Around counting the result, which has to be on the disk first. */
  storeResult: () => Promise<void>;
  settle: () => Promise<void>;
  /** False while the game on screen can't be stored. */
  isSaved: boolean;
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
  const [isSaved, setIsSaved] = React.useState(true);
  const keeperRef = React.useRef<GameKeeper | null>(null);
  const nameRef = React.useRef<GameName>({ name: "", seed: "0", createdAt: 0 });
  const opening = React.useRef(0);

  const gameRef = React.useRef(game);
  gameRef.current = game;
  const managementRef = React.useRef(management);
  managementRef.current = management;

  const labelsOf = React.useCallback(({ view }: NewGame): GameLabels => {
    const [awayTeam, homeTeam] = view.teams;
    return { ...nameRef.current, setup: { ...managementRef.current, awayTeam, homeTeam } };
  }, []);
  /** Between two games the keeper may be of the other one. */
  const keeperOf = React.useCallback(({ view }: NewGame): GameKeeper | null => {
    const keeper = keeperRef.current;
    return keeper?.id === view.gameInstanceId ? keeper : null;
  }, []);

  const decisionsSeen = React.useRef(0);
  React.useEffect(() => {
    if (!game) return;
    const keeper = keeperOf(game);
    keeper?.keep(game, labelsOf(game));
    const { length } = game.view.decisionLog;
    const wasAnswered = length > decisionsSeen.current;
    decisionsSeen.current = length;
    if (!game.answered) {
      if (wasAnswered) void keeper?.flush();
      return;
    }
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
      const position = keeper.position(now, labelsOf(now));
      if (position) keepLeftGame(position);
      void keeper.flush();
    };
    const latestOpening = opening;
    const keepIfHidden = () => {
      if (document.visibilityState === "hidden") keepPosition();
    };
    window.addEventListener("pagehide", keepPosition);
    document.addEventListener("visibilitychange", keepIfHidden);
    return () => {
      window.removeEventListener("pagehide", keepPosition);
      document.removeEventListener("visibilitychange", keepIfHidden);
      keepPosition();
      latestOpening.current++;
      void keeperRef.current?.stop();
      keeperRef.current = null;
    };
  }, [keeperOf, labelsOf]);

  const actions = React.useMemo<Omit<NewGameKeeper, "isSaved">>(() => {
    /** The last write of a game that was left must not say anything about the next one. */
    const tellFor = (id?: string) => (works: boolean) => {
      if (!keeperRef.current || keeperRef.current.id === id) setIsSaved(works);
    };
    const leave = () => {
      opening.current++;
      void keeperRef.current?.stop();
      keeperRef.current = null;
      setIsSaved(true);
    };
    const start = (now: NewGame) => {
      setIsSaved(true);
      keeperRef.current =
        engine?.begin(now, labelsOf(now), tellFor(now.view.gameInstanceId)) ?? null;
    };
    return {
      begin: (name) => {
        const now = gameRef.current;
        if (!now) return;
        leave();
        nameRef.current = name;
        start(now);
      },
      open: async (save) => {
        if (!engine) return { ok: false, why: "no engine" };
        const turn = ++opening.current;
        // The same game again, as it was last stored or as a file has just put it there.
        if (keeperRef.current?.id === save.id) {
          await keeperRef.current.drop();
          keeperRef.current = null;
        }
        const opened = await engine.open(save, tellFor(save.id));
        if (turn !== opening.current) {
          if (opened.ok) void opened.keeper.drop();
          return null;
        }
        if (!opened.ok) {
          // The game on screen was this one, and nothing stores it any more.
          if (gameRef.current && !keeperRef.current) setIsSaved(false);
          return opened;
        }
        leave();
        keeperRef.current = opened.keeper;
        const { setup: _setup, ...name } = opened.labels;
        nameRef.current = name;
        dispatch(showNewGame(opened.game));
        return opened;
      },
      leave,
      saveNow: async () => {
        const now = gameRef.current;
        if (!now) return null;
        if (keeperRef.current?.isGone()) {
          await keeperRef.current.drop();
          start(now);
        }
        const keeper = keeperRef.current;
        return keeper && (await keeper.flush()) ? keeper.id : null;
      },
      storeResult: async () => keeperRef.current?.stop(),
      settle: async () => keeperRef.current?.settle(),
    };
  }, [engine, dispatch, labelsOf]);

  return { ...actions, isSaved };
};
