import * as React from "react";

import { HelpNavigateContext } from "@feat/help/components/HelpAnchor";
import HelpBrowser from "@feat/help/components/HelpBrowser";
import type { HelpLocation } from "@feat/help/content/types";

import {
  BackButton,
  CloseButton,
  CloseXButton,
  Dialog,
  DialogHeader,
  DialogTitle,
  HelpButton,
  ScrollBody,
} from "./styles";

type Props = {
  /** Where to open, when something on screen needs explaining. Otherwise the last page read. */
  openAt?: HelpLocation;
  onOpenChange?: (open: boolean) => void;
};

const InstructionsModal: React.FunctionComponent<Props> = ({ openAt, onOpenChange }) => {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = React.useState(false);
  const [location, setLocation] = React.useState<HelpLocation>({});
  const [visit, setVisit] = React.useState(0);
  const [query, setQuery] = React.useState("");

  const goTo = React.useCallback((next: HelpLocation) => {
    setLocation(next);
    setVisit((count) => count + 1);
  }, []);

  const open = () => {
    if (openAt) goTo(openAt);
    ref.current?.showModal();
    setIsOpen(true);
    onOpenChange?.(true);
  };
  const close = () => ref.current?.close();

  /** Runs however the dialog was closed: a button, the backdrop, Escape or the phone's Back. */
  const handleClosed = () => {
    setIsOpen(false);
    onOpenChange?.(false);
  };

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
      <HelpButton onClick={open} aria-label="How to play" data-testid="instructions-help-button">
        ?
      </HelpButton>

      <Dialog
        ref={ref}
        onClick={handleClick}
        onClose={handleClosed}
        aria-label="How to Play"
        data-testid="instructions-modal"
      >
        <DialogHeader>
          {location.topicId ? (
            <BackButton onClick={() => goTo({})} data-testid="instructions-back-button">
              ← All help topics
            </BackButton>
          ) : (
            <DialogTitle>⚾ How to Play</DialogTitle>
          )}
          <CloseXButton onClick={close} aria-label="Close" data-testid="instructions-close-button">
            ✕
          </CloseXButton>
        </DialogHeader>

        <ScrollBody>
          {isOpen && (
            <HelpNavigateContext.Provider value={goTo}>
              <HelpBrowser
                inDialog
                location={location}
                visitKey={visit}
                query={query}
                onQueryChange={setQuery}
              />
            </HelpNavigateContext.Provider>
          )}
          <CloseButton onClick={close}>Got it!</CloseButton>
        </ScrollBody>
      </Dialog>
    </>
  );
};

export default InstructionsModal;
