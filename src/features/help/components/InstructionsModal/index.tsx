import * as React from "react";

import { useHeaderAction } from "@feat/gameplay/context/headerActions";
import { HELP_CLOSE_MESSAGE, HELP_FRAME_NAME, HELP_HOME } from "@feat/help/helpAddress";
import Icon from "@shared/components/Icon";

import { CloseXButton, Dialog, DialogHeader, DialogTitle, HelpButton, HelpFrame } from "./styles";

type Props = {
  /** Help address to open on, when something on screen needs explaining. Otherwise the last page read. */
  openAt?: string;
  onOpenChange?: (open: boolean) => void;
};

/**
 * The "?" button and its window, which frames the help site. Going to `/help/` instead would
 * unmount the game. The page's side of this is `help-site/src/scripts/inGame.ts`.
 */
const InstructionsModal: React.FunctionComponent<Props> = ({ openAt, onOpenChange }) => {
  const ref = React.useRef<HTMLDialogElement>(null);
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  // The frame is made on the first open and kept, so the help reopens where it was left.
  // A new `visit` makes a new frame, because changing `src` would add to the game's history.
  const [frame, setFrame] = React.useState<{ src: string; visit: number } | null>(null);

  const open = () => {
    if (openAt || !frame) {
      setFrame({ src: openAt ?? HELP_HOME, visit: (frame?.visit ?? 0) + 1 });
    }
    ref.current?.showModal();
    onOpenChange?.(true);
  };
  const inHeader = useHeaderAction("help", open);
  const close = () => ref.current?.close();

  React.useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const fromHelp = event.source !== null && event.source === frameRef.current?.contentWindow;
      if (fromHelp && event.data === HELP_CLOSE_MESSAGE) ref.current?.close();
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Only a press on the backdrop has the dialog itself as its target. The position check then
  // leaves out the dialog's own edges.
  const handleClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || e.target !== ref.current) return;
    const outside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (outside) close();
  };

  return (
    <>
      {!inHeader && (
        <HelpButton onClick={open} aria-label="How to play" data-testid="instructions-help-button">
          <Icon name="help" size={20} />
        </HelpButton>
      )}

      <Dialog
        ref={ref}
        onClick={handleClick}
        // Runs however the dialog was closed: a button, the backdrop, Escape or the phone's Back.
        onClose={() => onOpenChange?.(false)}
        aria-label="How to Play"
        data-testid="instructions-modal"
      >
        <DialogHeader>
          <DialogTitle>
            <Icon name="help" /> Help
          </DialogTitle>
          <CloseXButton onClick={close} aria-label="Close" data-testid="instructions-close-button">
            <Icon name="close" />
          </CloseXButton>
        </DialogHeader>
        {frame && (
          <HelpFrame
            key={frame.visit}
            ref={frameRef}
            src={frame.src}
            name={HELP_FRAME_NAME}
            title="How to Play"
            data-testid="instructions-frame"
          />
        )}
      </Dialog>
    </>
  );
};

export default InstructionsModal;
