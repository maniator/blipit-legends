import type { ThrownPitch } from "@blipit/scene3d/renderer/zone/thrownPitch";
import { thrownPitch } from "@blipit/scene3d/renderer/zone/thrownPitch";
import { closeLookOf } from "@feat/broadcast/closePitch/closeLook";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PlayEvent, RecordedPitch } from "@feat/gameplay/context/playEvents";

import { makeNewEngineTeams, startNewEngineGame } from "@test/helpers/newEngine";
import { takeTurn } from "@test/helpers/takeTurn";

export interface Filmed {
  script: PlayScript;
  pitch: ThrownPitch;
  recorded: RecordedPitch;
  /** The announcers have something to say about it. */
  close: boolean;
}

/** Every pitch of a game on the new engine that got to the plate. Half the hitters may be lefties. */
export const filmGame = async (
  seed: number,
  { lefties = false }: { lefties?: boolean } = {},
): Promise<Filmed[]> => {
  const teams = makeNewEngineTeams();
  if (lefties)
    for (const side of teams.playerOverrides)
      Object.values(side).forEach((player, i) => {
        if (i % 2) player.handedness = "L";
      });
  const game = startNewEngineGame(seed, teams);
  const events: PlayEvent[] = [];
  game.playOut(() => {
    const last = events.at(-1)?.seq ?? 0;
    events.push(...game.events().filter(({ seq }) => seq > last));
  });
  await takeTurn();
  let stage: Stage | null = null;
  const filmed: Filmed[] = [];
  for (const event of events) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    const pitch = thrownPitch(script);
    if (event.kind !== "pitch" || !event.recorded || !pitch) continue;
    const close = closeLookOf(event) !== null;
    filmed.push({ script, pitch, recorded: event.recorded, close });
  }
  return filmed;
};
