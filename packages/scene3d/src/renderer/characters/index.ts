import type { Character, LoadCharacterLibrary } from "../types";
import { disposeAssets, loadCharacterAssets } from "./assets";
import { Casting, type Look, VETERAN_FACES } from "./casting";
import { createCharacter } from "./character";
import { createIdentity } from "./identity";
import people from "./people.json";
import { disposePores } from "./skinMaterial";
import { TeamMarks } from "./teamMarks";

/** A face somebody else has borrowed too counts as this much further off in tone. */
const LENT_ALREADY = 0.15;
const toneOf = (name: string): number => people.find((p) => p.face === name)!.tone[0];

/** Fetches the models once and builds any number of players, coaches and umpires from them. */
export const loadCharacterLibrary: LoadCharacterLibrary = async ({ rosters, ...options }) => {
  const casting = new Casting(rosters);
  const facesOf = (ids: readonly string[]) =>
    ids.map((id) => casting.lookOf({ id, kind: "player" }).face);
  const first = rosters
    ? [...facesOf(rosters.flatMap((r) => r.playing)), ...VETERAN_FACES]
    : options.faces;
  const assets = await loadCharacterAssets({ ...options, faces: first });
  const cast = new Set<Character>();
  const teamMarks = new TeamMarks(options);
  let open = true;

  const fetchLater = (faces: readonly string[]) =>
    assets
      .fetchFaces(faces)
      // Left while they were on their way: nobody will ever wear them.
      .then(() => open || disposeAssets(assets))
      .catch(() => {});
  if (rosters) void fetchLater(facesOf(rosters.flatMap((r) => r.everyone)));

  /** How often each face has been lent out. */
  const lent = new Map<string, number>();
  /** Someone who comes in before their own face has arrived borrows the closest one there is. */
  const borrow = (look: Look): Look => {
    const veteran = VETERAN_FACES.includes(look.face);
    const arrived = [...assets.faces.keys()];
    const alike = arrived.filter((name) => VETERAN_FACES.includes(name) === veteran);
    const wanted = toneOf(look.face) * look.tint;
    const poor = (name: string) =>
      Math.abs(toneOf(name) - wanted) + LENT_ALREADY * (lent.get(name) ?? 0);
    const face = (alike.length ? alike : arrived).reduce((a, b) => (poor(b) < poor(a) ? b : a));
    lent.set(face, (lent.get(face) ?? 0) + 1);
    const bearded = people.find((p) => p.face === face)!.bearded;
    return { ...look, face, tint: 1, beard: bearded ? [0, 0, 0] : look.beard };
  };

  return {
    create: (spec) => {
      const look = casting.lookOf(spec);
      const own = assets.faces.has(look.face);
      if (!own && !spec.passing) void fetchLater([look.face]);
      const identity = createIdentity(spec, own ? look : borrow(look));
      const character = createCharacter(
        assets,
        { spec, identity, team: teamMarks.of(spec.look) },
        options.quality,
      );
      if (!own) character.outdated = () => assets.faces.has(look.face);
      cast.add(character);
      const { dispose } = character;
      character.dispose = () => {
        cast.delete(character);
        dispose();
      };
      return character;
    },
    welcome: async (people) => {
      for (const { id, look } of people) if (look) casting.remember(id, look);
      await assets.fetchFaces(facesOf(people.map(({ id }) => id)));
      // Left while they were on their way: nobody will ever wear them.
      if (!open) disposeAssets(assets);
    },
    dispose: () => {
      open = false;
      for (const character of [...cast]) character.dispose();
      teamMarks.dispose();
      disposeAssets(assets);
      disposePores();
    },
  };
};
