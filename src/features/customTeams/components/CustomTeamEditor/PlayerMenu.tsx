import * as React from "react";

import {
  Actions,
  Body,
  Title,
  WayOutButton,
  Window,
} from "@shared/components/ConfirmWindow/styles";
import { useQuestionWindow } from "@shared/components/ConfirmWindow/useQuestionWindow";

import { WindowBody } from "./playerStyles";
import { GenerateBtn, RemoveBtn } from "./styles";

type Props = {
  /** Whose menu it is. */
  name: string;
  /** Their look is not what it was when the editor opened. */
  canPutBack: boolean;
  onCopyGear: () => void;
  onPutBack: () => void;
  onRemove: () => void;
  onClose: () => void;
};

/** What is seldom needed for one player. */
export const PlayerMenu: React.FunctionComponent<Props> = ({
  name,
  canPutBack,
  onCopyGear,
  onPutBack,
  onRemove,
  onClose,
}) => {
  const { windowProps, focusRef, unlessTooSoon } = useQuestionWindow(onClose);
  const id = React.useId();
  return (
    <Window
      {...windowProps}
      role="dialog"
      aria-labelledby={`${id}-title`}
      data-testid="player-menu"
    >
      <Body>
        <Title id={`${id}-title`}>{name}</Title>
        <WindowBody>
          <GenerateBtn
            type="button"
            onClick={unlessTooSoon(onCopyGear)}
            data-testid="player-copy-gear"
          >
            Copy this gear to others
          </GenerateBtn>
          <GenerateBtn
            type="button"
            disabled={!canPutBack}
            onClick={unlessTooSoon(onPutBack)}
            data-testid="player-put-back"
          >
            Put their look back as it was
          </GenerateBtn>
          <RemoveBtn
            type="button"
            onClick={unlessTooSoon(onRemove)}
            data-testid="custom-team-remove-player-button"
          >
            Remove from the team
          </RemoveBtn>
        </WindowBody>
      </Body>
      <Actions>
        <WayOutButton ref={focusRef} type="button" onClick={onClose}>
          Close
        </WayOutButton>
      </Actions>
    </Window>
  );
};
