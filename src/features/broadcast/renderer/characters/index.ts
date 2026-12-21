import type { Character, LoadCharacterLibrary } from "@feat/broadcast/renderer/types";

import { loadCharacterAssets } from "./assets";
import { createCharacter } from "./character";

/** Fetches the models once and builds any number of players, coaches and umpires from them. */
export const loadCharacterLibrary: LoadCharacterLibrary = async (options) => {
  const assets = await loadCharacterAssets(options);
  const cast = new Set<Character>();
  return {
    create: (spec) => {
      const character = createCharacter(assets, spec, options.quality);
      cast.add(character);
      const { dispose } = character;
      character.dispose = () => {
        cast.delete(character);
        dispose();
      };
      return character;
    },
    dispose: () => {
      for (const character of [...cast]) character.dispose();
      Object.values(assets.textures).forEach((texture) => texture.dispose());
    },
  };
};
