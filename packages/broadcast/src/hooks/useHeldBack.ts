import * as React from "react";

import type { PresentationGate, PresentationSource } from "@feat/gameplay/context/presentation";

interface Options {
  gate: PresentationGate | null;
  source: PresentationSource;
  /** Changes when another game needs another park, which is always built afresh. */
  park: string;
  /** There is a picture on screen. */
  ready: boolean;
  /** Settles once the first pitch may be thrown. */
  whenReady: () => Promise<void>;
  /** The broadcast goes on the air, before the simulator may continue. */
  onOpen: () => void;
}

/**
 * The simulator may only continue once there is a picture to show it in. From then on the page
 * shows what the audience has seen, also while the picture is rebuilt for another quality or time
 * of day: letting go for those seconds would give away the play that was cut short. Another game
 * in another park starts over, with its own welcome.
 */
export const useHeldBack = ({ gate, source, park, ready, whenReady, onOpen }: Options): void => {
  const attach = gate?.attach;
  const [openPark, setOpenPark] = React.useState<string | null>(null);
  /** The park the picture on screen belongs to. */
  const pictured = React.useRef<string | null>(null);
  const open = openPark === park;

  React.useEffect(() => {
    if (!ready) pictured.current = null;
    // A new park comes with a new picture; until then `ready` is about the old one.
    pictured.current ??= ready ? park : null;
    if (open || !ready || pictured.current !== park) return;
    let mounted = true;
    // The park is on screen meanwhile; the first pitch waits so the welcome is not cut off.
    void whenReady().then(() => {
      if (!mounted) return;
      onOpen();
      setOpenPark(park);
    });
    return () => {
      mounted = false;
    };
  }, [open, park, ready, whenReady, onOpen]);

  React.useEffect(() => {
    if (!attach || !open) return;
    attach(source);
    return () => attach(null);
  }, [attach, open, source]);

  // Nor is anything new thrown behind the loading screen, whatever the pace.
  const hold = gate?.hold;
  const blind = open && !ready;
  React.useEffect(() => (hold && blind ? hold() : undefined), [hold, blind]);
};
