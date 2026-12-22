import * as React from "react";

import type { PresentationGate, PresentationSource } from "@feat/gameplay/context/presentation";

interface Options {
  gate: PresentationGate | null;
  source: PresentationSource;
  /** There is a picture on screen. */
  ready: boolean;
  /** Settles once the first pitch may be thrown. */
  whenReady: () => Promise<void>;
}

/**
 * The simulator may only continue once there is a picture to show it in. From then on the page
 * shows what the audience has seen, also while the picture is rebuilt for another quality or time
 * of day: letting go for those seconds would give away the play that was cut short.
 */
export const useHeldBack = ({ gate, source, ready, whenReady }: Options): void => {
  const attach = gate?.attach;
  const [opened, setOpened] = React.useState(false);
  React.useEffect(() => {
    if (opened || !ready) return;
    let mounted = true;
    // The park is on screen meanwhile; the first pitch waits so the welcome is not cut off.
    void whenReady().then(() => mounted && setOpened(true));
    return () => {
      mounted = false;
    };
  }, [opened, ready, whenReady]);

  React.useEffect(() => {
    if (!attach || !opened) return;
    attach(source);
    return () => attach(null);
  }, [attach, opened, source]);
};
