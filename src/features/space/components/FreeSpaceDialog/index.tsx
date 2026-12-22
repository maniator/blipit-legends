import * as React from "react";

import { type KeptDownload, keptDownloads, removeDownload } from "@feat/space/freeSpace";
import { useUnsaved } from "@feat/space/useUnsaved";
import ModalShell from "@shared/components/ModalShell";
import { appLog } from "@shared/utils/logger";

import type { Download } from "@storage/deviceSpace";

import { About, Button, Downloads, Row, Text } from "./styles";

const NAMES: Record<Download, { name: string; without: string }> = {
  voices: { name: "Studio voices", without: "Your device\u2019s own voice announces instead." },
  offline_3d: { name: "3D for offline", without: "It downloads again when you watch in 3D." },
  announcers: { name: "Recorded announcers", without: "They play from the internet instead." },
};

const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

type Props = { onClose: () => void };

/** How to make room on a full device, with what BlipIt itself can do without. */
const FreeSpaceDialog: React.FunctionComponent<Props> = ({ onClose }) => {
  const unsaved = useUnsaved();
  const [downloads, setDownloads] = React.useState<KeptDownload[]>([]);
  const [removing, setRemoving] = React.useState(false);
  const [note, setNote] = React.useState("");

  const look = React.useCallback(async () => {
    try {
      setDownloads(await keptDownloads());
    } catch (err: unknown) {
      appLog.warn("[FreeSpaceDialog] could not look at the downloads:", err);
    }
  }, []);
  React.useEffect(() => void look(), [look]);

  const remove = async ({ item, bytes }: KeptDownload) => {
    setRemoving(true);
    try {
      const isGone = await removeDownload(item);
      setNote(
        isGone
          ? `${NAMES[item].name} removed.${bytes > 0 ? ` That freed about ${megabytes(bytes)}.` : ""}`
          : `${NAMES[item].name} couldn\u2019t be removed.`,
      );
    } catch (err: unknown) {
      appLog.error("[FreeSpaceDialog] could not remove a download:", err);
      setNote(`${NAMES[item].name} couldn\u2019t be removed.`);
    }
    await look();
    setRemoving(false);
  };

  const cannotOpen = unsaved.includes("open");
  return (
    <ModalShell open title="Free up space" onClose={onClose}>
      <Text>
        Your phone or computer has no room left, so BlipIt can&rsquo;t save. Delete photos, videos
        or apps you don&rsquo;t need, and don&rsquo;t wait long: a browser may erase what BlipIt has
        saved, teams and seasons too, when a device stays full.{" "}
        {downloads.length > 0 && "You can also remove what BlipIt has downloaded:"}
      </Text>
      {downloads.length > 0 && (
        <Downloads>
          {downloads.map((kept) => (
            <Row key={kept.item}>
              <span>
                {NAMES[kept.item].name} {kept.bytes > 0 && `(${megabytes(kept.bytes)})`}
                <About>{NAMES[kept.item].without}</About>
              </span>
              <Button
                type="button"
                onClick={() => void remove(kept)}
                disabled={removing}
                aria-label={`Remove ${NAMES[kept.item].name}`}
              >
                Remove
              </Button>
            </Row>
          ))}
        </Downloads>
      )}
      <Text role="status">
        {note} {unsaved.length === 0 && "BlipIt can save again."}
      </Text>
      {cannotOpen && (
        <Button type="button" onClick={() => window.location.reload()}>
          Reload
        </Button>
      )}
    </ModalShell>
  );
};

export default FreeSpaceDialog;
