import * as React from "react";

import { broadcastSupport } from "@feat/broadcast/support";
import { useLocalStorage, useMediaQuery } from "usehooks-ts";

import OfflineSection from "../OfflineSection";
import type { GameView } from "../ViewSwitcher";
import VoiceQuestion from "../VoiceQuestion";

/**
 * Installing an app runs none of its code, and an app on an iPhone's Home Screen does not share
 * Safari's downloads. So the installed app offers the voices itself, until it gets an answer. Only
 * to people who watch in 3D: nobody else hears of it here.
 */
const InstalledAppOffer: React.FunctionComponent = () => {
  const installed = useMediaQuery("(display-mode: standalone)");
  const [view] = useLocalStorage<GameView>("gameView", "classic");
  return installed && view === "broadcast" ? <Offer /> : null;
};

const Offer: React.FunctionComponent = () => {
  const [problem] = React.useState(broadcastSupport);
  if (problem) return null;
  return (
    <VoiceQuestion title="Get the studio announcers for 3D games?">
      <OfflineSection />
    </VoiceQuestion>
  );
};

export default InstalledAppOffer;
