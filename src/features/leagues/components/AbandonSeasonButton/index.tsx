import * as React from "react";
import { createPortal } from "react-dom";

import { reportLeagueAbandoned } from "@feat/league/analytics/leagueReports";
import { patchStored } from "@feat/league/utils/seasonLock";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";
import type { SeasonRecord } from "@storage/types";

import {
  AbandonDialog,
  AbandonDialogActions,
  AbandonError,
  AbandonTitle,
  CancelButton,
  DangerButton,
} from "./styles";

type Props = { season: Pick<SeasonRecord, "id" | "name"> };

/** Ends the active season after a confirmation, which frees the user to start a new one. */
const AbandonSeasonButton: React.FunctionComponent<Props> = ({ season }) => {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();

  const [problem, setProblem] = React.useState<string | null>(null);

  const [saving, setSaving] = React.useState(false);

  const open = () => {
    setProblem(null);
    dialogRef.current?.showModal();
  };

  const abandon = async () => {
    setProblem(null);
    setSaving(true);
    try {
      const db = await getDb();
      // The season may have finished in the meantime; a champion must not be thrown away.
      const seasonDoc = await db.seasons.findOne(season.id).exec();
      const isAbandoned =
        !seasonDoc ||
        (await patchStored(
          seasonDoc,
          { status: "abandoned", completedAt: Date.now() },
          ({ status }) => status === "active",
        ));
      if (!isAbandoned) {
        // Only another tab can have ended it, and this one doesn't hear of that by itself.
        setProblem("This season has already ended in another tab. Reload the page to see it.");
        return;
      }
      if (seasonDoc) reportLeagueAbandoned(seasonDoc);
    } catch (err) {
      appLog.error("[AbandonSeasonButton] could not abandon the season:", err);
      setProblem("Something went wrong. Please try again.");
      return;
    } finally {
      setSaving(false);
    }
    dialogRef.current?.close();
  };

  return (
    <>
      <DangerButton type="button" onClick={open} data-testid="abandon-season-button">
        Abandon season
      </DangerButton>
      {/* In the body, so a page can put the button inside a live region such as a banner. */}
      {createPortal(
        <AbandonDialog
          ref={dialogRef}
          onCancel={(e) => {
            if (saving) e.preventDefault();
          }}
          role="alertdialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
        >
          <AbandonTitle id={titleId}>Abandon &apos;{season.name}&apos;?</AbandonTitle>
          <p id={descriptionId} style={{ margin: 0 }}>
            In-flight games are kept for reference but the season won&apos;t continue. This cannot
            be undone.
          </p>
          {problem && <AbandonError role="alert">{problem}</AbandonError>}
          <AbandonDialogActions>
            <CancelButton
              type="button"
              onClick={() => dialogRef.current?.close()}
              disabled={saving}
            >
              Cancel
            </CancelButton>
            <DangerButton
              type="button"
              onClick={abandon}
              disabled={saving}
              data-testid="confirm-abandon-season"
            >
              Abandon
            </DangerButton>
          </AbandonDialogActions>
        </AbandonDialog>,
        document.body,
      )}
    </>
  );
};

export default AbandonSeasonButton;
