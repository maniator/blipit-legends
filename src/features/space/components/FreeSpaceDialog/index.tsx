import * as React from "react";

import { type KeptDownload, keptDownloads, removeDownload } from "@feat/space/freeSpace";
import { unsavedText } from "@feat/space/unsavedText";
import { useDeviceFull, useUnsaved } from "@feat/space/useUnsaved";
import ModalShell from "@shared/components/ModalShell";
import { appLog } from "@shared/utils/logger";

import { checkForRoom, dismissUnsaved, type Download, type Unsaved } from "@storage/deviceSpace";

import { About, Button, Downloads, Row, Text } from "./styles";

const NAMES: Record<Download, { name: string; without: string }> = {
  voices: { name: "Studio voices", without: "Your device\u2019s own voice announces instead." },
  offline_3d: { name: "3D for offline", without: "It downloads again when you watch in 3D." },
  announcers: { name: "Recorded announcers", without: "They play from the internet instead." },
};

const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

const LOOK_FOR_ROOM_MS = 5_000;
/** What goes on: the game keeps trying, and the database takes a reload. */
const LASTING: Unsaved[] = ["game", "open"];

type Props = { onClose: () => void };

/** How to make room on a full device, with what BlipIt itself can do without. */
const FreeSpaceDialog: React.FunctionComponent<Props> = ({ onClose }) => {
  const unsaved = useUnsaved();
  const isFull = useDeviceFull();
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
  React.useEffect(() => {
    if (!isFull) return;
    const timer = setInterval(() => void checkForRoom(), LOOK_FOR_ROOM_MS);
    return () => clearInterval(timer);
  }, [isFull]);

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
    await checkForRoom();
    await look();
    setRemoving(false);
  };

  const cannotOpen = unsaved.includes("open");
  const close = () => {
    // What is said here is over, and in a game nothing else would take the note away.
    if (!isFull) unsaved.filter((kind) => !LASTING.includes(kind)).forEach(dismissUnsaved);
    onClose();
  };
  return (
    <ModalShell open title="Free up space" onClose={close}>
      <Text role="status">
        {!isFull && "BlipIt can save again."} {unsaved.includes("erased") && unsavedText(unsaved)}
      </Text>
      <Text>
        {isFull ? (
          <>
            Your phone or computer has no room left, so BlipIt can&rsquo;t save. Delete photos,
            videos or apps you don&rsquo;t need, and don&rsquo;t wait long: a browser may erase what
            BlipIt has saved, teams and seasons too, when a device stays full.
          </>
        ) : (
          <>
            Your phone or computer may still have little room left. To keep this from happening
            again, delete photos, videos or apps you don&rsquo;t need.
          </>
        )}{" "}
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
      <Text role="status">{note}</Text>
      {cannotOpen && (
        <Button type="button" onClick={() => window.location.reload()}>
          Reload
        </Button>
      )}
    </ModalShell>
  );
};

export default FreeSpaceDialog;
