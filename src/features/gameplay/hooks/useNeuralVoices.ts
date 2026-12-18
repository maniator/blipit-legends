import { useLocalStorage } from "usehooks-ts";

export function useNeuralVoices() {
  const [optIn, setNeural] = useLocalStorage<unknown>("neuralCommentary", false);
  const [selected, setPair] = useLocalStorage<unknown>("neuralPair", "classic");
  const pair = selected === "alternate" ? ("alternate" as const) : ("classic" as const);
  return { neural: optIn === true, pair, setNeural, setPair };
}
