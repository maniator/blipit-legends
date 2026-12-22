import type { Character, LoadCharacterLibrary } from "@feat/broadcast/renderer/types";
import { appLog } from "@shared/utils/logger";

import { disposeAssets, loadCharacterAssets } from "./assets";
import { Casting, type Look, VETERAN_FACES } from "./casting";
import { createCharacter } from "./character";
import { createIdentity } from "./identity";
import people from "./people.json";

const toneOf = (name: string): number => people.find((p) => p.face === name)!.tone[0];

/** Fetches the models once and builds any number of players, coaches and umpires from them. */
export const loadCharacterLibrary: LoadCharacterLibrary = async ({ rosters, ...options }) => {
  const casting = new Casting(rosters);
  const facesOf = (ids: readonly string[]) =>
    ids.map((id) => casting.lookOf({ id, kind: "player" }).face);
  const first = rosters && [...facesOf(rosters.flatMap((r) => r.playing)), ...VETERAN_FACES];
  const assets = await loadCharacterAssets({ ...options, faces: first });
  const cast = new Set<Character>();
  let open = true;

  const fetchLater = (faces: readonly string[]) =>
    assets
      .fetchFaces(faces)
      .then(() => {
        if (!open) disposeAssets(assets);
      })
      .catch((error: unknown) => {
        // Offline, or the game was left: whoever is missing gets a stand-in.
        if (open) appLog.warn("[broadcast] some faces did not load:", error);
      });
  if (rosters) void fetchLater(facesOf(rosters.flatMap((r) => r.everyone)));

  /** Someone who comes in before their own face has arrived borrows the closest one there is. */
  const present = (look: Look): Look => {
    if (assets.faces.has(look.face)) return look;
    void fetchLater([look.face]);
    const apart = (name: string) => Math.abs(toneOf(name) - toneOf(look.face));
    const face = [...assets.faces.keys()].reduce((a, b) => (apart(b) < apart(a) ? b : a));
    return { ...look, face, tint: 1 };
  };

  return {
    create: (spec) => {
      const identity = createIdentity(spec, present(casting.lookOf(spec)));
      const character = createCharacter(assets, { spec, identity }, options.quality);
      cast.add(character);
      const { dispose } = character;
      character.dispose = () => {
        cast.delete(character);
        dispose();
      };
      return character;
    },
    dispose: () => {
      open = false;
      for (const character of [...cast]) character.dispose();
      disposeAssets(assets);
    },
  };
};
