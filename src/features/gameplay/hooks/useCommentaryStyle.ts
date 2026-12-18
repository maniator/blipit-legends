import { useLocalStorage } from "usehooks-ts";

export function useCommentaryStyle() {
  const [stored, setStyle] = useLocalStorage<unknown>("commentaryStyle", "tv");
  return [stored === "radio" ? "radio" : "tv", setStyle] as const;
}

export function useVoicePack() {
  const [stored, setRecorded] = useLocalStorage<unknown>("recordedCommentary", false);
  return [stored === true, setRecorded] as const;
}
