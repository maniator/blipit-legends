import * as React from "react";

import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";
import type { SeasonRecord } from "@storage/types";

import {
  AbandonDialog,
  AbandonDialogActions,
  AbandonError,
  CancelButton,
  DangerButton,
} from "./styles";

type Props = { season: Pick<SeasonRecord, "id" | "name"> };

/** Ends the active season after a confirmation, which frees the user to start a new one. */
const AbandonSeasonButton: React.FunctionComponent<Props> = ({ season }) => {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();

  const [failed, setFailed] = React.useState(false);

  const abandon = async () => {
    setFailed(false);
    try {
      const db = await getDb();
      const seasonDoc = await db.seasons.findOne(season.id).exec();
      // The season may have finished in the meantime; a champion must not be thrown away.
      if (seasonDoc?.status === "active") {
        await seasonDoc.patch({ status: "abandoned", completedAt: Date.now() });
      }
    } catch (err) {
      appLog.error("[AbandonSeasonButton] could not abandon the season:", err);
      setFailed(true);
      return;
    }
    dialogRef.current?.close();
  };

  return (
    <>
      <DangerButton
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        data-testid="abandon-season-button"
      >
        Abandon season
      </DangerButton>
      <AbandonDialog
        ref={dialogRef}
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <h2 id={titleId} style={{ margin: "0 0 12px" }}>
          Abandon &apos;{season.name}&apos;?
        </h2>
        <p id={descriptionId} style={{ margin: 0 }}>
          In-flight games are kept for reference but the season won&apos;t continue. This cannot be
          undone.
        </p>
        {failed && (
          <AbandonError role="alert">Something went wrong. Please try again.</AbandonError>
        )}
        <AbandonDialogActions>
          <CancelButton type="button" onClick={() => dialogRef.current?.close()}>
            Cancel
          </CancelButton>
          <DangerButton type="button" onClick={abandon} data-testid="confirm-abandon-season">
            Abandon
          </DangerButton>
        </AbandonDialogActions>
      </AbandonDialog>
    </>
  );
};

export default AbandonSeasonButton;
