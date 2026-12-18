import * as React from "react";

import { isDialogBackdropClick } from "@shared/utils/isDialogBackdropClick";

import HelpContent from "../HelpContent";
import {
  CloseButton,
  CloseXButton,
  Dialog,
  DialogHeader,
  DialogTitle,
  HelpButton,
  ScrollBody,
} from "./styles";

const InstructionsModal: React.FunctionComponent = () => {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  const open = () => ref.current?.showModal();
  const close = () => ref.current?.close();

  const handleClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (isDialogBackdropClick(e)) close();
  };

  return (
    <>
      <HelpButton onClick={open} aria-label="How to play" data-testid="instructions-help-button">
        ?
      </HelpButton>

      <Dialog
        ref={ref}
        onClick={handleClick}
        aria-labelledby={titleId}
        data-testid="instructions-modal"
      >
        <DialogHeader>
          <DialogTitle id={titleId}>⚾ How to Play</DialogTitle>
          <CloseXButton onClick={close} aria-label="Close" data-testid="instructions-close-button">
            ✕
          </CloseXButton>
        </DialogHeader>

        <ScrollBody>
          <HelpContent />
          <CloseButton onClick={close}>Got it!</CloseButton>
        </ScrollBody>
      </Dialog>
    </>
  );
};

export default InstructionsModal;
