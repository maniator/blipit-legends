import * as React from "react";

import type { Strategy } from "@feat/gameplay/context/index";
import Icon from "@shared/components/Icon";

import { STRATEGIES } from "./strategies";
import { Choice, Choices, Effect, Mark, Name } from "./styles";

type Props = {
  label: string;
  /** The strategy in use. Left out where nothing is chosen yet. */
  value?: Strategy;
  onChoose: (strategy: Strategy) => void;
};

/**
 * One button a strategy, with what it does. Buttons and not radios: arrow keys would change a
 * running game with every step, while tabbing through these only reads them.
 */
const StrategyChoices: React.FunctionComponent<Props> = ({ label, value, onChoose }) => {
  const id = React.useId();
  return (
    <Choices role="group" aria-label={label}>
      {STRATEGIES.map(({ value: strategy, name, effect }) => {
        const chosen = strategy === value;
        return (
          <Choice
            key={strategy}
            type="button"
            $chosen={chosen}
            aria-pressed={value === undefined ? undefined : chosen}
            aria-labelledby={`${id}-${strategy}`}
            aria-describedby={`${id}-${strategy}-effect`}
            onClick={() => onChoose(strategy)}
          >
            <span>
              <Name id={`${id}-${strategy}`}>{name}</Name>
              <Effect id={`${id}-${strategy}-effect`}>{effect}</Effect>
            </span>
            {chosen && (
              <Mark>
                <Icon name="check" />
              </Mark>
            )}
          </Choice>
        );
      })}
    </Choices>
  );
};

export default StrategyChoices;
