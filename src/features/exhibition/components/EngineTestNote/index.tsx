import * as React from "react";

import { isEngineTrial, setEngineTrial } from "@feat/gameplay/engineAdapter/switch";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import StatusBanner from "@shared/components/StatusBanner";
import styled from "styled-components";

const Note = styled(StatusBanner)`
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

/** Says that this browser tries out the new engine, and offers the way back. */
const EngineTestNote: React.FunctionComponent = () => {
  const [on, setOn] = React.useState(isEngineTrial);
  if (!on) return null;

  const turnOff = () => {
    setEngineTrial(false);
    setOn(false);
  };
  return (
    <Note
      variant="info"
      title="Trying the new engine"
      action={
        <ActionBtn type="button" onClick={turnOff} data-testid="engine-trial-off">
          Use today&apos;s engine
        </ActionBtn>
      }
    >
      Games you start here run on the new engine. They can&apos;t be saved yet: leaving the game,
      even for the home screen, ends it.
    </Note>
  );
};

export default EngineTestNote;
