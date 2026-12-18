import type { Pairing } from "@feat/gameplay/broadcast/commentary/personalities";
import { useLocalStorage } from "usehooks-ts";

export function useNeuralVoices() {
  const [optIn, setNeural] = useLocalStorage<unknown>("neuralCommentary", false);
  const [selected, setPair] = useLocalStorage<unknown>("neuralPair", "classic");
  const pair: Pairing = selected === "alternate" ? "alternate" : "classic";
  return { neural: optIn === true, pair, setNeural, setPair };
}
