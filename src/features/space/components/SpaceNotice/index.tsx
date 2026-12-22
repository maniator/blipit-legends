import * as React from "react";

import { setFreeSpaceOpen } from "@feat/space/freeSpace";
import { unsavedText, unsavedTitle } from "@feat/space/unsavedText";
import Icon from "@shared/components/Icon";
import {
  Actions,
  Banner,
  DismissButton,
  Message,
  ReloadButton,
} from "@shared/components/UpdateBanner/styles";

import { dismissUnsaved, type Unsaved } from "@storage/deviceSpace";

type Props = { unsaved: readonly Unsaved[] };

/** Says, below any page but a game, that the device is full and what that means. */
const SpaceNotice: React.FunctionComponent<Props> = ({ unsaved }) => (
  <Banner role="alert" data-testid="space-notice">
    <Message>
      <Icon name="warning" /> <strong>{unsavedTitle(unsaved)}.</strong> {unsavedText(unsaved)}
    </Message>
    <Actions>
      <ReloadButton type="button" onClick={() => setFreeSpaceOpen(true)}>
        Free up space
      </ReloadButton>
      <DismissButton
        type="button"
        onClick={() => dismissUnsaved()}
        aria-label="Dismiss space notice"
      >
        <Icon name="close" />
      </DismissButton>
    </Actions>
  </Banner>
);

export default SpaceNotice;
