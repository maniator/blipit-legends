import * as React from "react";

import {
  Actions,
  Body,
  Title,
  WayOutButton,
  Window,
} from "@shared/components/ConfirmWindow/styles";
import { useQuestionWindow } from "@shared/components/ConfirmWindow/useQuestionWindow";

import type { PlayerLook } from "@storage/types";

import type { EditorPlayer, EditorState, RosterSection } from "./editorState";
import { LOOK_PARTS, type LookPart, withPart } from "./playerParts";
import { Chip, Chips, WindowBody } from "./playerStyles";
import { rollMany } from "./randomLooks";
import { SaveBtn } from "./styles";

type Who = "all" | RosterSection;

type Props = {
  state: EditorState;
  looks: ReadonlyMap<string, PlayerLook>;
  /** Whose gear the others get. Without anybody, everybody gets something new. */
  copyFrom?: EditorPlayer;
  onChange: (looks: Record<string, PlayerLook>, what: string) => void;
  onClose: () => void;
};

const WHO: readonly { id: Who; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "lineup", label: "Lineup" },
  { id: "bench", label: "Bench" },
  { id: "pitchers", label: "Pitchers" },
];
const PART_NAMES: Record<LookPart, string> = { face: "Faces", body: "Bodies", gear: "Gear" };
const PARTS = Object.keys(LOOK_PARTS) as LookPart[];

const plural = (count: number): string => `${count} player${count === 1 ? "" : "s"}`;

/** New looks for many players at once, or one player's gear for the others. */
export const LooksWindow: React.FunctionComponent<Props> = ({
  state,
  looks,
  copyFrom,
  onChange,
  onClose,
}) => {
  const { windowProps, focusRef, unlessTooSoon } = useQuestionWindow(onClose);
  const id = React.useId();
  const [who, setWho] = React.useState<Who>("all");
  const [parts, setParts] = React.useState<readonly LookPart[]>(copyFrom ? ["gear"] : ["face"]);
  const [withPicked, setWithPicked] = React.useState(false);

  const { lineup, bench, pitchers, handPicked = {} } = state;
  const listed: readonly EditorPlayer[] =
    who === "all" ? [...lineup, ...bench, ...pitchers] : state[who];
  const others = listed.filter((player) => player.id !== copyFrom?.id);
  const isPicked = (player: EditorPlayer) =>
    parts.some((part) => handPicked[player.id]?.includes(part));
  const picked = others.filter(isPicked).length;
  const targets = withPicked ? others : others.filter((player) => !isPicked(player));
  const ids = targets.map((player) => player.id);
  const name = copyFrom?.name.trim() || "This player";

  const goAhead = () => {
    const source = copyFrom && looks.get(copyFrom.id);
    const copied = () =>
      Object.fromEntries(
        ids.flatMap((one) => {
          const look = looks.get(one);
          return look && source ? [[one, withPart(look, source, "gear")]] : [];
        }),
      );
    onChange(
      copyFrom ? copied() : rollMany(looks, ids, parts),
      copyFrom ? `the gear of ${plural(ids.length)}` : `the looks of ${plural(ids.length)}`,
    );
    onClose();
  };

  return (
    <Window
      {...windowProps}
      role="dialog"
      aria-labelledby={`${id}-title`}
      data-testid="looks-window"
    >
      <Body>
        <Title id={`${id}-title`}>{copyFrom ? `Copy ${name}’s gear` : "New looks for many"}</Title>
        <WindowBody>
          {!copyFrom && (
            <Chips role="group" aria-label="What changes">
              {PARTS.map((part) => (
                <Chip
                  key={part}
                  type="button"
                  aria-pressed={parts.includes(part)}
                  onClick={() =>
                    setParts(
                      parts.includes(part) ? parts.filter((one) => one !== part) : [...parts, part],
                    )
                  }
                >
                  {PART_NAMES[part]}
                </Chip>
              ))}
            </Chips>
          )}
          <Chips role="group" aria-label="Who changes">
            {WHO.map((option) => (
              <Chip
                key={option.id}
                type="button"
                aria-pressed={who === option.id}
                onClick={() => setWho(option.id)}
              >
                {option.label}
              </Chip>
            ))}
          </Chips>
          <p>
            {copyFrom
              ? "Socks, sleeves, gloves, shoes and bat. Faces and bodies stay their own."
              : "Names, positions and ratings stay. Free faces go first, so nobody has a twin."}
            {parts.includes("body") && " Bodies change power and speed a little."}
          </p>
          {picked > 0 && (
            <Chip
              type="button"
              aria-pressed={withPicked}
              onClick={() => setWithPicked(!withPicked)}
              data-testid="looks-with-picked"
            >
              {picked === 1
                ? "Also the 1 you already changed"
                : `Also the ${picked} you already changed`}
            </Chip>
          )}
        </WindowBody>
      </Body>
      <Actions>
        <WayOutButton ref={focusRef} type="button" onClick={onClose}>
          Cancel
        </WayOutButton>
        <SaveBtn
          type="button"
          disabled={ids.length === 0 || parts.length === 0}
          onClick={unlessTooSoon(goAhead)}
          data-testid="looks-go-ahead"
        >
          {ids.length === 0
            ? "Nobody to change"
            : `${copyFrom ? "Copy to" : "Change"} ${plural(ids.length)}`}
        </SaveBtn>
      </Actions>
    </Window>
  );
};
