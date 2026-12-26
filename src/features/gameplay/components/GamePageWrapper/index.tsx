import * as React from "react";

import Icon from "@shared/components/Icon";
import { useBeforeUnload, useBlocker } from "react-router";

import { SavingBanner } from "./styles";

interface Props {
  children: (onSavingStateChange: (saving: boolean) => void) => React.ReactNode;
}

/** Holds back leaving a game's page while its career stats are being stored. */
const GamePageWrapper: React.FunctionComponent<Props> = ({ children }) => {
  const [isCommitting, setIsCommitting] = React.useState(false);

  const blocker = useBlocker(isCommitting);

  // When a navigation attempt occurs while isCommitting is true, the blocker
  // captures it and enters "blocked" state. The blocker predicate alone won't
  // auto-proceed — we must call blocker.proceed() once the commit finishes so
  // the deferred navigation can continue.
  React.useEffect(() => {
    if (blocker.state === "blocked" && !isCommitting) {
      blocker.proceed?.();
    }
  }, [blocker, isCommitting]);

  useBeforeUnload(
    React.useCallback(
      (event) => {
        if (isCommitting) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [isCommitting],
    ),
  );

  return (
    <>
      {children(setIsCommitting)}
      {blocker.state === "blocked" && (
        <SavingBanner role="status" aria-live="polite" data-testid="saving-stats-banner">
          <Icon name="saves" /> Saving stats… Navigation will continue automatically.
        </SavingBanner>
      )}
    </>
  );
};

export default GamePageWrapper;
