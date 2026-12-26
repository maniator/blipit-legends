import * as React from "react";
import { flushSync } from "react-dom";

import { PageContainer } from "@shared/components/PageLayout/styles";
import { DEMO_SEED_DONE_KEY } from "@shared/hooks/useSeedDemoTeams";
import { appLog } from "@shared/utils/logger";

import { deleteRawDatabases } from "@storage/rawIndexedDb";

import { ActionButton, Actions, Details, Text, Title } from "./styles";

interface Props {
  error: unknown;
  /** Switches to a newer version of the app that is ready to be used, and reloads. */
  onUpdate: () => void;
}

type Notice = "still-failing" | "erase-failed";

const NOTICES: Record<Notice, string> = {
  "still-failing": "It still can't be opened. Your data hasn't changed.",
  "erase-failed":
    "Not everything could be erased. Close other tabs with the game open and try again.",
};

const RETRIED_KEY = "ballgame:dataUpgradeRetried";

const reload = () => window.location.reload();

/** Whether this page is here again after "Try again". */
const wasRetried = (): boolean => {
  try {
    return sessionStorage.getItem(RETRIED_KEY) !== null;
  } catch {
    return false;
  }
};

const rememberRetry = () => {
  try {
    sessionStorage.setItem(RETRIED_KEY, "1");
  } catch {
    // Only the message after the reload is lost.
  }
};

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
  const [notice, setNotice] = React.useState<Notice | null>(() =>
    wasRetried() ? "still-failing" : null,
  );
  const eraseButtonRef = React.useRef<HTMLButtonElement>(null);
  const code = describeError(error);

  const handleRetry = async () => {
    setBusy(true);
    rememberRetry();
    // A plain reload would keep running this version while a newer one is waiting.
    const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
    if (registration?.waiting) onUpdate();
    else reload();
  };

  const handleKeep = () => {
    flushSync(() => setConfirmingErase(false));
    eraseButtonRef.current?.focus();
  };

  const handleErase = async () => {
    setBusy(true);
    try {
      await deleteRawDatabases();
      // Starting over includes the two teams that every new player gets.
      localStorage.removeItem(DEMO_SEED_DONE_KEY);
      // The page that was open may be about something that no longer exists.
      window.location.assign("/");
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
          device. Nothing was deleted. Try again, or come back in a few days: the game updates
          itself, and an update may fix this.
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
        </Actions>
        <Text role="status">{notice && NOTICES[notice]}</Text>
        {confirmingErase ? (
          <>
            <Text role="alert">
              This permanently deletes every team, save, season and stat on this device. It
              can&apos;t be undone.
            </Text>
            <Actions>
              <ActionButton
                type="button"
                $variant="secondary"
                onClick={handleKeep}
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
              ref={eraseButtonRef}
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
          Problem code: {code}.{" "}
          <a href={`/contact?source=data-upgrade&code=${code}`}>Report this problem</a>
        </Details>
      </main>
    </PageContainer>
  );
};

export default DataUpgradeFailed;
