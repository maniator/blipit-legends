import type { GameAction, State } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { LogAction } from "@feat/gameplay/context/logReducer";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import type {
  GameKeeper,
  ManagerChoices,
  NewEngine,
  NewGame,
  TwoEngineState,
} from "@feat/gameplay/context/newEngine";
import { goOn, throwPitch, withNewEngine } from "@feat/gameplay/context/newEngine";
import type { ModPreset, TeamCustomPlayerOverrides } from "@feat/gameplay/context/playerTypes";
import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducer from "@feat/gameplay/context/reducer";
import { newEngine } from "@feat/gameplay/engineAdapter";
import type { Session } from "@feat/gameplay/engineAdapter/sessionType";
import { show } from "@feat/gameplay/engineAdapter/view";

const SPOTS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
const CONTACT: ModPreset[] = [-10, -5, 0, 5, 10];

/** Nine batters, three on the bench and five pitchers, the first and last of them starters. */
export const makeNewEngineTeams = () => {
  const overrides = (side: string): TeamCustomPlayerOverrides => {
    const hitters = SPOTS.map((position, i): [string, TeamCustomPlayerOverrides[string]] => [
      `${side}${i + 1}`,
      { nickname: `${side} ${position}`, position, contactMod: CONTACT[i % 5], handedness: "R" },
    ]);
    const bench = [1, 2, 3].map((n): [string, TeamCustomPlayerOverrides[string]] => [
      `${side}-bench${n}`,
      {
        nickname: `${side} Bench ${n}`,
        position: "LF",
        contactMod: CONTACT[n + 1],
        handedness: n === 2 ? "L" : "R",
      },
    ]);
    const pitchers = [1, 2, 3, 4, 5].map((n): [string, TeamCustomPlayerOverrides[string]] => [
      `${side}-arm${n}`,
      {
        nickname: `${side} Arm ${n}`,
        position: "SP",
        handedness: n === 4 ? "L" : "R",
        pitchingRole: n === 1 || n === 5 ? "SP" : "RP",
      },
    ]);
    return Object.fromEntries([...hitters, ...bench, ...pitchers]);
  };
  const ids = (pick: (side: string) => string[]): [string[], string[]] => [pick("A"), pick("H")];
  return {
    teams: ["away", "home"] as [string, string],
    teamLabels: ["Visitors", "Hosts"] as [string, string],
    playerOverrides: [overrides("A"), overrides("H")] as [
      TeamCustomPlayerOverrides,
      TeamCustomPlayerOverrides,
    ],
    lineupOrder: ids((side) => SPOTS.map((_, i) => `${side}${i + 1}`)),
    rosterBench: ids((side) => [1, 2, 3].map((n) => `${side}-bench${n}`)),
    rosterPitchers: ids((side) => [1, 2, 3, 4, 5].map((n) => `${side}-arm${n}`)),
    gameInstanceId: "test-game",
  };
};

export const WATCHING: ManagerChoices = {
  managerMode: false,
  managedTeam: 0,
  strategy: "balanced",
  decisionValues: DEFAULT_MANAGER_DECISION_VALUES,
};

/** A new engine whose games stand still and are never stored. */
export const makeIdleEngine = (change: Partial<NewEngine> = {}): NewEngine => ({
  start: (state) => ({ view: { ...state }, notes: [] }),
  act: (game) => ({ game, lines: [], events: [] }),
  begin: ({ view }) => makeIdleKeeper(view.gameInstanceId),
  open: async () => ({ ok: false, why: "missing" }),
  carryOver: async () => null,
  ...change,
});

export const makeIdleKeeper = (id = "game"): GameKeeper => ({
  id,
  keep: () => {},
  flush: async () => true,
  isGone: () => false,
  exists: async () => true,
  position: () => null,
  stop: async () => {},
  drop: async () => {},
  settle: async () => {},
});

/** For screens that only ask whether the new engine plays. */
export const someNewGame: NewGame = { view: createFreshGameState(["A", "B"]), notes: [] };

type EngineGame = Session["running"]["game"];

/** A game on the new engine, behind the same reducer that the screens use. */
export const startNewEngineGame = (seed = 1, payload: Record<string, unknown> = {}) => {
  const log: string[] = [];
  const write = (action: LogAction) => {
    if (action.type === "log" && action.payload) log.push(action.payload);
  };
  const reduce = withNewEngine(withPlayEvents(reducer(write)), { current: newEngine }, (line) =>
    log.push(line),
  );
  let sim: TwoEngineState = {
    game: createFreshGameState(["A", "B"]),
    events: [],
    nextSeq: 1,
    newGame: null,
  };
  const send = (action: GameAction): State => {
    sim = reduce(sim, action);
    // On screen this follows once the answer is stored.
    if (sim.newGame?.answered) sim = reduce(sim, goOn());
    return sim.game;
  };
  send({
    type: "setTeams",
    payload: { ...makeNewEngineTeams(), newEngineSeed: seed, ...payload },
  });
  const session = () => sim.newGame as Session;
  const pitch = (choices: Partial<ManagerChoices> = {}) =>
    send(throwPitch({ ...WATCHING, ...choices }));
  return {
    log,
    send,
    pitch,
    /** Lets the computer play the rest of the game. */
    playOut: (afterPitch: () => void = () => {}): void => {
      for (let i = 0; i < 2000 && !sim.game.gameOver; i++) {
        pitch();
        afterPitch();
      }
      if (!sim.game.gameOver) throw new Error("The game never ended");
    },
    view: () => sim.game,
    events: () => sim.events,
    session,
    /** Puts the game in a situation that would take many pitches to come up by itself. */
    arrange: (change: (now: EngineGame["now"]) => void): State => {
      const { running } = session();
      const game = structuredClone(running.game);
      change(game.now);
      const moved = { ...running, game };
      const newGame: Session = { ...session(), running: moved, view: show(sim.game, moved) };
      sim = { ...sim, newGame, game: newGame.view };
      return sim.game;
    },
  };
};
export type NewEngineGame = ReturnType<typeof startNewEngineGame>;
