import * as React from "react";

import Icon from "../Icon";
import type { MoreAction, MoreChoice, MoreItem } from "../props";
import { SelectBox } from "../shared.styles";
import { ActionRow, ChoiceRow, List, Note, Words } from "./styles";

type Props = {
  items: readonly MoreItem[];
  /** Closes the panel, so what was asked for can be seen. */
  onClose: () => void;
};

const Action: React.FunctionComponent<{ item: MoreAction; onClose: () => void }> = ({
  item: { icon, label, note, onPress },
  onClose,
}) => {
  const press = () => {
    onClose();
    onPress?.();
  };
  return (
    <ActionRow type="button" onClick={press} disabled={!onPress}>
      <Icon name={icon} />
      <Words>
        {label}
        {note && <Note>{note}</Note>}
      </Words>
    </ActionRow>
  );
};

const Choice: React.FunctionComponent<{ item: MoreChoice }> = ({
  item: { icon, label, note, value, options, onChange },
}) => {
  const noteId = React.useId();
  return (
    <ChoiceRow>
      <Icon name={icon} />
      <Words>
        {label}
        {note && <Note id={noteId}>{note}</Note>}
      </Words>
      <SelectBox
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        aria-describedby={note ? noteId : undefined}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectBox>
    </ChoiceRow>
  );
};

/** The one place for extras, so the bar over the picture never grows with them. */
const MorePanel: React.FunctionComponent<Props> = ({ items, onClose }) => (
  <List data-testid="broadcast-more">
    {items.map((item) => (
      <li key={item.id}>
        {item.kind === "action" ? <Action item={item} onClose={onClose} /> : <Choice item={item} />}
      </li>
    ))}
  </List>
);

export default MorePanel;
