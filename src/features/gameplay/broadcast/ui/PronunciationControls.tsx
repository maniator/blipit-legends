import * as React from "react";

import { cleanName, validName } from "@feat/gameplay/broadcast/commentary/pronunciation";
import { Button } from "@feat/gameplay/components/GameControls/styles";
import { useAnnouncer, useVoicePack } from "@feat/gameplay/hooks/useCommentaryStyle";
import { usePronunciations } from "@feat/gameplay/hooks/usePronunciations";
import { previewAnnouncer } from "@feat/gameplay/utils/announce";
import styled from "styled-components";
import { useLocalStorage } from "usehooks-ts";

import { ViewSelect } from "./styles";

const Editor = styled.details`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderPanel};
  & label,
  & select {
    display: block;
    margin-block: ${({ theme }) => theme.spacing.sm};
  }
  & select,
  & input {
    box-sizing: border-box;
    width: 100%;
  }
  & input {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: ${({ theme }) => theme.spacing.sm};
    background: ${({ theme }) => theme.colors.bgInputSm};
    border: 1px solid ${({ theme }) => theme.colors.borderForm};
    border-radius: ${({ theme }) => theme.radii.md};
    color: ${({ theme }) => theme.colors.textPrimary};
    font: inherit;
    font-size: ${({ theme }) => theme.fontSizes.body};
  }
  & button {
    font-size: inherit;
    min-height: ${({ theme }) => theme.sizes.btnLg};
    margin: 0 ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.sm} 0;
    padding: ${({ theme }) => theme.spacing.sm};
  }
  & button:disabled {
    cursor: default;
    opacity: 0.65;
  }
  &:focus-visible,
  & :focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
  }
`;

interface Props {
  stopPreview: React.RefObject<(() => void) | undefined>;
}

export function PronunciationControls({ stopPreview }: Props) {
  const [name, setName] = React.useState("");
  const [reading, setReading] = React.useState("");
  const [playing, setPlaying] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const { pronunciations, change } = usePronunciations();
  const [master] = useLocalStorage("announcementVolume", 1);
  const [recorded] = useVoicePack();
  const lead = useAnnouncer("lead").channel;
  const analyst = useAnnouncer("analyst").channel;
  const key = cleanName(name);
  const text = cleanName(reading);
  const saved = pronunciations.get(key);
  const muted = !master || (!lead.level && !analyst.level);

  function edit(value: string) {
    setName(value);
    setReading(pronunciations.get(cleanName(value)) ?? "");
    setMessage("");
  }

  function preview() {
    stopPreview.current?.();
    if (playing) return;
    setPlaying(true);
    setMessage("");
    stopPreview.current = previewAnnouncer(lead.level ? "lead" : "analyst", {
      recorded,
      text,
      onFinish(result) {
        setPlaying(false);
        if (result === "busy") setMessage("Try again between plays.");
        if (result === "unavailable") setMessage("Name preview unavailable on this device.");
      },
    });
  }

  return (
    <Editor
      onToggle={(event) => {
        if (!event.currentTarget.open && playing) stopPreview.current?.();
      }}
    >
      <summary>Name pronunciation</summary>
      <small>Use the full name as shown in the game. This changes speech only.</small>
      {pronunciations.size > 0 && (
        <ViewSelect
          aria-label="Saved pronunciations"
          value={saved ? key : ""}
          onChange={(event) => edit(event.target.value)}
        >
          <option value="">Add a name</option>
          {Array.from(pronunciations.keys(), (item) => (
            <option key={item}>{item}</option>
          ))}
        </ViewSelect>
      )}
      <label>
        Player or team name
        <input
          type="text"
          autoComplete="off"
          maxLength={56}
          placeholder="José Peña"
          value={name}
          onChange={(event) => edit(event.target.value)}
        />
      </label>
      <label>
        Say it as
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={72}
          placeholder="Ho-zay Pen-ya"
          value={reading}
          onChange={(event) => {
            setReading(event.target.value);
            setMessage("");
          }}
        />
      </label>
      <Button
        type="button"
        $variant="home"
        disabled={muted || (!playing && !validName(text))}
        onClick={preview}
      >
        {playing ? "Stop sample" : "Try name"}
      </Button>
      <Button
        type="button"
        disabled={!validName(key) || !validName(text) || saved === text}
        onClick={() => {
          change(key, text);
          setMessage("Pronunciation saved.");
        }}
      >
        Save name
      </Button>
      {saved && (
        <Button
          type="button"
          $variant="home"
          onClick={() => {
            change(key, "");
            edit("");
          }}
        >
          Remove name
        </Button>
      )}
      {message && <div role="status">{message}</div>}
    </Editor>
  );
}
