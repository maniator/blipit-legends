import * as React from "react";

import Icon from "@shared/components/Icon";

import {
  ModalBody,
  ModalCloseButton,
  ModalDialog,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "./styles";

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  open?: boolean;
  className?: string;
}

const ModalShell: React.FunctionComponent<ModalShellProps> = ({
  title,
  onClose,
  children,
  footer,
  open = false,
  className,
}) => {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else {
      if (dialog.open) dialog.close();
    }
  }, [open]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    dialog.addEventListener("cancel", handleCancel);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
    };
  }, [onClose]);

  return (
    <ModalDialog ref={dialogRef} className={className} aria-labelledby={titleId}>
      <ModalHeader>
        <ModalTitle id={titleId}>{title}</ModalTitle>
        <ModalCloseButton type="button" onClick={onClose} aria-label="Close dialog">
          <Icon name="close" />
        </ModalCloseButton>
      </ModalHeader>
      <ModalBody>{children}</ModalBody>
      {footer !== undefined && <ModalFooter>{footer}</ModalFooter>}
    </ModalDialog>
  );
};

export default ModalShell;
