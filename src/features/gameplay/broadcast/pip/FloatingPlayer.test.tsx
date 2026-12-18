import * as React from "react";

import type { ScoreboardSnapshot } from "@feat/gameplay/broadcast/model/graphics";
import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import type { BroadcastSnapshot } from "@feat/gameplay/broadcast/model/types";
import type { BroadcastCanvasProps } from "@feat/gameplay/broadcast/ui/BroadcastCanvas";
import FieldView from "@feat/gameplay/broadcast/ui/FieldView";
import type { ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import {
  type ContextValue,
  GameProviderWrapper,
  useGameContext,
} from "@feat/gameplay/context/index";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { FloatingGameRoute } from "./route";
import { hasExternalBroadcast } from "./visibility";

let renderer: BroadcastCanvasProps;
vi.mock("@feat/gameplay/broadcast/ui/BroadcastCanvas", () => ({
  default: (props: BroadcastCanvasProps) => {
    renderer = props;
    return <div data-testid="field3d" />;
  },
}));
const mixer = {
  setVolumes: vi.fn(),
  dispose: vi.fn(),
  clearCues: vi.fn(),
  setPaused: vi.fn(),
  cue: vi.fn(),
};
vi.mock("@feat/gameplay/broadcast/audio", () => ({ createBroadcastAudio: vi.fn(() => mixer) }));

const ctx = {
  scale: vi.fn(),
  fillRect: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  translate: vi.fn(),
  rotate: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  fillText: vi.fn(),
  drawImage: vi.fn(),
};
const baseRoute = { away: false, setPinned: vi.fn(), returnToGame: vi.fn() };
let game: ContextValue;
const committed = vi.fn();
function Harness({ decision = false }: { decision?: boolean }) {
  game = useGameContext();
  const [mode, setMode] = React.useState<ViewMode>("classic");
  const [paused, setPaused] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const [pacer] = React.useState(() => new BroadcastPacer());
  return (
    <FieldView
      pacer={pacer}
      mode={mode}
      onModeChange={setMode}
      gameStarted
      player={{ setPaused, muted, setMuted, decision }}
      playback={{ paused, speed: 700 }}
      customTeams={[]}
    />
  );
}

function scene(decision = false) {
  return (
    <FloatingGameRoute.Provider value={baseRoute}>
      <GameProviderWrapper typedCommentary onDispatch={committed}>
        <Harness decision={decision} />
      </GameProviderWrapper>
    </FloatingGameRoute.Provider>
  );
}
const toggle = () => fireEvent.click(screen.getByTestId("broadcast-pip"));
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return { ...ctx, canvas: this } as unknown as CanvasRenderingContext2D;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps an in-app Classic picture current, plays only new deliveries, and controls one mixer", async () => {
  localStorage.setItem("broadcastCrowdLevel", "0.4");
  localStorage.setItem("broadcastEffects", "0.8");
  localStorage.setItem("broadcastMusicLevel", "0.65");
  const { unmount } = render(scene());
  act(() =>
    game.dispatch({
      type: "restore_game",
      payload: makeState({
        teamLabels: ["Comets", "Royals"],
        score: [4, 2],
        inningRuns: [[4], [2]],
        inning: 9,
        atBat: 1,
        balls: 2,
        strikes: 1,
        outs: 2,
        baseLayout: [1, 0, 1],
      }),
    }),
  );
  committed.mockClear();
  toggle();
  const panel = await screen.findByTestId("floating-player");
  expect(panel).toHaveAttribute("data-destination", "inline");
  expect(hasExternalBroadcast()).toBe(false);
  const player = within(panel);
  expect(player.getByRole("img")).toHaveAccessibleName(
    "Comets 4, Royals 2, BOT 9, 2 balls, 1 strike, 2 outs, runners on 1, 3",
  );
  fireEvent.click(player.getByLabelText("Pause game"));
  expect(ctx.fillText).toHaveBeenCalledWith(
    "PAUSED",
    expect.anything(),
    expect.anything(),
    expect.anything(),
  );
  fireEvent.click(player.getByLabelText("Resume game"));
  fireEvent.click(player.getByLabelText("Mute broadcast"));
  expect(mixer.setVolumes).toHaveBeenLastCalledWith({
    crowd: 0,
    effects: 0,
    ambience: 0,
    music: 0,
  });
  fireEvent.click(player.getByLabelText("Unmute broadcast"));
  expect(mixer.setVolumes).toHaveBeenLastCalledWith({
    crowd: 0.4,
    effects: 0.8,
    ambience: 0,
    music: 0.65,
  });
  fireEvent.click(player.getByLabelText("Move player to top"));
  expect(player.getByLabelText("Move player to bottom")).toBeVisible();
  expect(committed).not.toHaveBeenCalled();
  const raf = vi.spyOn(window, "requestAnimationFrame");
  act(() => game.dispatch({ type: "wait", payload: { pitchType: "fastball" } }));
  expect(raf).toHaveBeenCalled();
  expect(committed).toHaveBeenCalledTimes(1);
  fireEvent.click(player.getByLabelText("Close player"));
  expect(screen.queryByTestId("floating-player")).toBeNull();
  raf.mockClear();
  toggle();
  await screen.findByTestId("floating-player");
  expect(raf).not.toHaveBeenCalled();
  expect(committed).toHaveBeenCalledTimes(1);
  unmount();
  expect(mixer.dispose).toHaveBeenCalledTimes(1);
  expect(baseRoute.setPinned.mock.calls).toEqual([[true], [false], [true], [false]]);
});

it("uses the drawn 3D score and restores personal framing after a mode change", async () => {
  localStorage.setItem("broadcastQuality", JSON.stringify("high"));
  localStorage.setItem("broadcastCamera", JSON.stringify("wide"));
  render(scene());
  toggle();
  const panel = await screen.findByTestId("floating-player");
  fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
  await screen.findByTestId("field3d");
  expect(renderer.camera).toBe("automatic");
  expect(renderer.quality).toBe("low");
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const snapshot = {
    teamLabels: ["Away", "Home"],
    score: [1, 3],
    inning: 10,
    atBat: 0,
    balls: 1,
    strikes: 2,
    outs: 1,
    gameOver: false,
    players: [{ role: "runner", base: 2 }],
  } as BroadcastSnapshot;
  act(() => renderer.frameOutput?.(canvas, snapshot));
  expect(ctx.drawImage).toHaveBeenCalledWith(canvas, 0, 46, 320, 180);
  expect(within(panel).getByRole("img")).toHaveAccessibleName(
    /Away 1, Home 3, TOP 10.*runners on 2/,
  );
  const trot: ScoreboardSnapshot = {
    ...snapshot,
    score: [3, 3],
    liveResult: {
      kind: "play",
      team: 0,
      label: "Home run",
      title: "2 runs score",
      detail: "Sam Reed",
    },
  };
  act(() => renderer.frameOutput?.(canvas, trot));
  expect(within(panel).getByRole("img")).toHaveAccessibleName(
    "Away 3, Home 3, TOP 10, Home run, 2 runs score, Sam Reed",
  );
  expect(ctx.fillText).toHaveBeenCalledWith("HOME RUN", 236, 13, 154);
  act(() => renderer.frameOutput?.(canvas, snapshot));
  expect(within(panel).getByRole("img")).toHaveAccessibleName(/runners on 2/);
  fireEvent.click(within(panel).getByLabelText("Return to game"));
  expect(renderer.frameOutput).toBeUndefined();
  expect(renderer.camera).toBe("wide");
  expect(renderer.quality).toBe("high");
  expect(screen.getByTestId("broadcast-pip")).toHaveFocus();
  expect(committed).not.toHaveBeenCalled();
});

it("uses one Document PiP portal and exposes manager decisions with an operable return", async () => {
  const target = Object.assign(new EventTarget(), {
    close: vi.fn(),
    document: document.implementation.createHTMLDocument(),
  });
  const requestWindow = vi.fn(async () => target);
  vi.stubGlobal("documentPictureInPicture", { requestWindow });
  const { rerender } = render(scene());
  toggle();
  await waitFor(() => expect(target.document.body.querySelector("canvas")).not.toBeNull());
  expect(screen.queryByTestId("floating-player")).toBeNull();
  rerender(scene(true));
  const panel = within(target.document.body);
  expect(panel.getByLabelText("Pause game").hasAttribute("disabled")).toBe(true);
  expect(target.document.querySelector("canvas")?.getAttribute("aria-label")).toContain(
    "Decision needed",
  );
  act(() => panel.getByText(/Decision needed/).click());
  expect(requestWindow).toHaveBeenCalledTimes(1);
  expect(target.close).toHaveBeenCalledTimes(1);
  expect(hasExternalBroadcast()).toBe(false);
  expect(target.document.body.querySelector("canvas")).toBeNull();
});
