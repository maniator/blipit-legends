import * as React from "react";

import { useStudioVoices } from "@feat/broadcast/voices/useStudioVoices";

import VoicePackSection from "../VoicePackSection";
import { Card } from "./styles";

/**
 * Asks about the studio voices where the player has not been asked yet. It belongs in the page,
 * never over the picture: it must not cover, move or delay a manager decision.
 */
const VoiceQuestion: React.FunctionComponent<React.PropsWithChildren<{ title?: string }>> = ({
  title = "Want more natural announcers?",
  children,
}) => {
  const { state, choice, recorded } = useStudioVoices();
  const [asked, setAsked] = React.useState(false);
  const asking = recorded === false && choice === "ask" && state.status === "available";
  // Stays to show the download it started, until that is over.
  React.useEffect(() => {
    if (asking) setAsked(true);
  }, [asking]);
  const following = asked && (state.status === "downloading" || state.status === "failed");
  if (recorded !== false) return null;
  if (!asking && !(following && choice !== "no")) return null;

  return (
    <Card aria-label="Studio voices" data-testid="voice-question">
      <h2>{title}</h2>
      <VoicePackSection />
      {children}
    </Card>
  );
};

export default VoiceQuestion;
