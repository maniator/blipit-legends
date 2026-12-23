import * as React from "react";

import { isLeagueSave } from "@feat/leagues/utils/leagueSave";
import ConfirmWindow from "@shared/components/ConfirmWindow";
import Icon from "@shared/components/Icon";

import { formatSaveDate } from "@storage/saveIO";
import type { SaveRecord } from "@storage/types";

import { ActionBtn, SaveActions, SaveCard, SaveDate, SaveInfo, SaveList, SaveName } from "./styles";

interface Props {
  saves: SaveRecord[];
  /** Optional: transform a save name before display (e.g. resolve ct_* IDs). Defaults to identity. */
  resolveName?: (name: string) => string;
  onLoad: (slot: SaveRecord) => void;
  onExport?: (slot: SaveRecord) => void;
  onDelete: (id: string) => void;
  /** data-testid for the <ul> element. Default: "saves-list" */
  listTestId?: string;
}

const SaveSlotList: React.FunctionComponent<Props> = ({
  saves,
  resolveName,
  onLoad,
  onExport,
  onDelete,
  listTestId = "saves-list",
}) => {
  const [asked, setAsked] = React.useState<SaveRecord | null>(null);
  const nameOf = (save: SaveRecord) => resolveName?.(save.name) ?? save.name;

  return (
    <>
      <SaveList data-testid={listTestId}>
        {saves.map((s) => {
          const displayName = nameOf(s);
          return (
            <SaveCard key={s.id} data-testid="saves-list-item">
              <SaveInfo>
                <SaveName title={displayName}>{displayName}</SaveName>
                <SaveDate data-testid="slot-date">{formatSaveDate(s.updatedAt)}</SaveDate>
                {isLeagueSave(s) && <SaveDate data-testid="slot-league">League game</SaveDate>}
                <SaveDate data-testid="slot-seed">Seed: {s.seed}</SaveDate>
              </SaveInfo>
              <SaveActions>
                <ActionBtn
                  type="button"
                  $variant="primary"
                  onClick={() => onLoad(s)}
                  data-testid="load-save-button"
                >
                  Load
                </ActionBtn>
                {onExport && (
                  <ActionBtn
                    type="button"
                    onClick={() => onExport(s)}
                    data-testid="export-save-button"
                  >
                    Export
                  </ActionBtn>
                )}
                <ActionBtn
                  type="button"
                  $variant="danger"
                  onClick={() => setAsked(s)}
                  aria-label="Delete save"
                  data-testid="delete-save-button"
                >
                  <Icon name="close" />
                </ActionBtn>
              </SaveActions>
            </SaveCard>
          );
        })}
      </SaveList>
      {asked && (
        <ConfirmWindow
          title="Delete this save?"
          goAhead="Delete"
          onClose={() => setAsked(null)}
          onGoAhead={() => {
            setAsked(null);
            onDelete(asked.id);
          }}
        >
          {nameOf(asked)}. This can’t be undone.
        </ConfirmWindow>
      )}
    </>
  );
};

export default SaveSlotList;
