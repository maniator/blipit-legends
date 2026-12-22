import * as React from "react";

import { useLocalStorage } from "usehooks-ts";

import { useBroadcastSettings } from "../settings";
import { QuietButton } from "../shared.styles";
import { Note } from "./styles";

/**
 * Says once that 3D is still being built. Belongs below the picture: above it, on phones, it
 * pushes the controls off the screen.
 */
const BetaNote: React.FunctionComponent = () => {
  const [seen, setSeen] = useLocalStorage("broadcastBetaNoteSeen", false);
  const [{ watching }] = useBroadcastSettings();
  // Radio has no field to make errors on.
  if (seen || watching === "radio") return null;
  return (
    <Note aria-label="About 3D Broadcast" data-testid="beta-note">
      <p>
        3D Broadcast is in beta. We’re still building it, so you may spot a few errors on the field.
        You can switch back to Classic at any time, and your game carries on.
      </p>
      <QuietButton type="button" onClick={() => setSeen(true)}>
        Got it
      </QuietButton>
    </Note>
  );
};

export default BetaNote;
