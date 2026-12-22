import * as React from "react";

import { PageContainer } from "@shared/components/PageLayout/styles";
import { appLog } from "@shared/utils/logger";

import { deleteRawDatabases, readRawBackup } from "@storage/rawIndexedDb";
import { downloadJson } from "@storage/saveIO";

import { ActionButton, Actions, Details, Text, Title } from "./styles";

interface Props {
  error: unknown;
  /** Switches to a newer version of the app that is ready to be used, and reloads. */
  onUpdate: () => void;
}

type Notice = "copied" | "copy-failed" | "erase-failed";

const NOTICES: Record<Notice, string> = {
  copied:
    "The copy was sent to your downloads. The game can't load it back in yet, so keep your data here too.",
  "copy-failed": "The copy could not be made. Your data is still here, untouched.",
  "erase-failed":
    "Not everything could be erased. Close other tabs with the game open and try again.",
};

const reload = () => window.location.reload();

/** The error's short code, such as DM4, for a bug report. */
const describeError = (error: unknown): string => {
  const { code } = (error ?? {}) as { code?: unknown };
  return typeof code === "string" ? code : "unknown";
};

/**
 * Takes the place of the app when the data on this device can't be upgraded. The other pages
 * must not show then: they would look empty, as if everything had been lost.
 */
const DataUpgradeFailed: React.FunctionComponent<Props> = ({ error, onUpdate }) => {
  const [busy, setBusy] = React.useState(false);
  const [confirmingErase, setConfirmingErase] = React.useState(false);
  const [notice, setNotice] = React.useState<Notice | null>(null);

  const handleRetry = async () => {
    setBusy(true);
    // A plain reload would keep running this version while a newer one is waiting.
    const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
    if (registration?.waiting) onUpdate();
    else reload();
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      const backup = await readRawBackup();
      const day = backup.createdAt.slice(0, 10);
      downloadJson(JSON.stringify(backup), `ballgame-data-${day}.json`);
      setNotice("copied");
    } catch (err: unknown) {
      appLog.error("[DataUpgradeFailed] could not copy the data:", err);
      setNotice("copy-failed");
    } finally {
      setBusy(false);
    }
  };

  const handleErase = async () => {
    setBusy(true);
    try {
      await deleteRawDatabases();
      reload();
    } catch (err: unknown) {
      appLog.error("[DataUpgradeFailed] could not erase the data:", err);
      setNotice("erase-failed");
      setBusy(false);
    }
  };

  return (
    <PageContainer data-testid="data-upgrade-failed">
      <main>
        <Title>Your data is safe, but it can&apos;t be opened yet</Title>
        <Text>
          This version of the game can&apos;t open the teams, saves, seasons and stats on this
          device. Nothing was deleted. Try again, or come back later: the next version may fix it.
        </Text>
        <Actions>
          <ActionButton
            type="button"
            $variant="primary"
            onClick={() => void handleRetry()}
            disabled={busy}
          >
            Try again
          </ActionButton>
          <ActionButton
            type="button"
            $variant="secondary"
            onClick={() => void handleDownload()}
            disabled={busy}
            data-testid="download-data-copy"
          >
            Download a copy of my data
          </ActionButton>
        </Actions>
        <Text role="status">{notice && NOTICES[notice]}</Text>
        {confirmingErase ? (
          <>
            <Text role="alert">
              This permanently deletes every team, save, season and stat on this device. It
              can&apos;t be undone, and the game can&apos;t load a downloaded copy back in yet.
            </Text>
            <Actions>
              <ActionButton
                type="button"
                $variant="secondary"
                onClick={() => setConfirmingErase(false)}
                disabled={busy}
                autoFocus
              >
                Keep my data
              </ActionButton>
              <ActionButton
                type="button"
                $variant="danger"
                onClick={() => void handleErase()}
                disabled={busy}
                data-testid="confirm-erase-data"
              >
                Erase everything
              </ActionButton>
            </Actions>
          </>
        ) : (
          <Actions>
            <ActionButton
              type="button"
              $variant="danger"
              onClick={() => setConfirmingErase(true)}
              disabled={busy}
              data-testid="erase-data"
            >
              Erase my data and start over…
            </ActionButton>
          </Actions>
        )}
        <Details>
          Problem code: {describeError(error)}.{" "}
          <a href="/contact?source=data-upgrade">Report this problem</a>
        </Details>
      </main>
    </PageContainer>
  );
};

export default DataUpgradeFailed;
