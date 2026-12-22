import * as React from "react";

import { renameSeason } from "@feat/league/storage/leagueStore";
import { SEASON_NAME_MAX_LENGTH } from "@feat/league/utils/seasonName";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";

import type { SeasonRecord } from "@storage/types";

import {
  RenameError,
  RenameForm,
  RenameIconButton,
  RenameInput,
  SeasonTitle,
  StatusChip,
} from "./styles";

const STATUS_LABELS = { active: "Active", complete: "Complete", abandoned: "Abandoned" } as const;

interface Props {
  season: Pick<SeasonRecord, "id" | "name" | "status">;
}

/** The season's name as the page title, with a button to change it in place. */
const SeasonName: React.FunctionComponent<Props> = ({ season }) => {
  const [draft, setDraft] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const problemId = React.useId();

  // Closing the form removes the focused element, so focus goes back to where it came from.
  const renameButtonRef = React.useRef<HTMLButtonElement>(null);
  const returnFocusRef = React.useRef(false);
  React.useEffect(() => {
    if (draft !== null || !returnFocusRef.current) return;
    returnFocusRef.current = false;
    renameButtonRef.current?.focus();
  }, [draft]);

  const close = () => {
    returnFocusRef.current = true;
    setProblem(null);
    setDraft(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (draft === null || saving) return;
    if (!draft.trim()) {
      setProblem("Enter a name.");
      return;
    }
    setSaving(true);
    try {
      await renameSeason(season.id, draft);
      close();
    } catch (err) {
      appLog.error("[SeasonName] could not rename the season:", err);
      setProblem("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (draft === null) {
    return (
      <SeasonTitle>
        {season.name}{" "}
        <StatusChip $status={season.status}>{STATUS_LABELS[season.status]}</StatusChip>
        <RenameIconButton
          ref={renameButtonRef}
          type="button"
          onClick={() => setDraft(season.name)}
          aria-label="Rename season"
          title="Rename season"
          data-testid="rename-season-button"
        >
          <Icon name="edit" />
        </RenameIconButton>
      </SeasonTitle>
    );
  }

  return (
    <RenameForm onSubmit={(event) => void save(event)}>
      <RenameInput
        autoFocus
        value={draft}
        maxLength={SEASON_NAME_MAX_LENGTH}
        onChange={(event) => {
          setDraft(event.target.value);
          setProblem(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
        aria-label="Season name"
        aria-invalid={problem !== null}
        aria-describedby={problem !== null ? problemId : undefined}
        data-testid="season-name-input"
      />
      <RenameIconButton type="submit" disabled={saving} aria-label="Save season name">
        <Icon name="check" />
      </RenameIconButton>
      <RenameIconButton type="button" onClick={close} disabled={saving} aria-label="Cancel">
        <Icon name="close" />
      </RenameIconButton>
      {problem !== null && <RenameError id={problemId}>{problem}</RenameError>}
    </RenameForm>
  );
};

export default SeasonName;
