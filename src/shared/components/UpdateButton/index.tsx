import * as React from "react";

import { OpenUpdateNotice } from "./context";
import { Button } from "./styles";

/** Only one of these is on a screen. */
export const UPDATE_BUTTON_ID = "update-button";

/** Stays on every screen after "Later", until the new version is in use. */
const UpdateButton: React.FunctionComponent = () => {
  const open = React.useContext(OpenUpdateNotice);
  if (!open) return null;
  return (
    <Button type="button" id={UPDATE_BUTTON_ID} onClick={open} data-testid="update-button">
      Update
    </Button>
  );
};

export default UpdateButton;
