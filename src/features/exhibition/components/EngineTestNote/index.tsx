import * as React from "react";

import { isEngineTrial, setEngineTrial } from "@feat/gameplay/engineAdapter/switch";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import StatusBanner from "@shared/components/StatusBanner";

/** Says that this browser tries out the new engine, and offers the way back. */
const EngineTestNote: React.FunctionComponent = () => {
  const [on, setOn] = React.useState(isEngineTrial);
  if (!on) return null;

  const turnOff = () => {
    setEngineTrial(false);
    setOn(false);
  };
  return (
    <StatusBanner
      variant="info"
      title="Trying the new engine"
      action={
        <ActionBtn type="button" onClick={turnOff} data-testid="engine-trial-off">
          Use today&apos;s engine
        </ActionBtn>
      }
    >
      Games you start here run on the new engine. They can&apos;t be saved yet, so keep the page
      open until the game is over.
    </StatusBanner>
  );
};

export default EngineTestNote;
