import * as React from "react";

import Icon from "@shared/components/Icon";

import {
  Choice,
  Choices,
  ControlLabel,
  ControlRow,
  ControlValue,
  Slider,
  Swatch,
  SwatchDot,
  SwatchRow,
  Tick,
} from "./controlStyles";

type RangeRowProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  describe: (value: number) => string;
  onChange: (value: number) => void;
};

/** A slider that says in words how it stands. */
export const RangeRow: React.FunctionComponent<RangeRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  describe,
  onChange,
}) => {
  const id = React.useId();
  const words = describe(value);
  return (
    <ControlRow>
      <ControlLabel htmlFor={id}>{label}</ControlLabel>
      <Slider
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={words}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <ControlValue htmlFor={id}>{words}</ControlValue>
    </ControlRow>
  );
};

type ChoiceRowProps<T extends string> = {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
};

/** Two to four choices, all in view. */
export const ChoiceRow = <T extends string>({
  label,
  value,
  options,
  onChange,
}: ChoiceRowProps<T>) => {
  const id = React.useId();
  return (
    <ControlRow>
      <ControlLabel as="span" id={id}>
        {label}
      </ControlLabel>
      <Choices role="radiogroup" aria-labelledby={id}>
        {options.map((option) => (
          <Choice key={option.value}>
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </Choice>
        ))}
      </Choices>
    </ControlRow>
  );
};

type SwatchChoice = { value: string; label: string; color: string };

type SwatchesProps = {
  label: string;
  value: string;
  options: readonly SwatchChoice[];
  onChange: (value: string) => void;
  /** Lets any other color be picked too. */
  anyColor?: boolean;
};

/** Colors to pick from, each with a name for people who can't tell them apart. */
export const SwatchesRow: React.FunctionComponent<SwatchesProps> = ({
  label,
  value,
  options,
  onChange,
  anyColor = false,
}) => {
  const id = React.useId();
  const isListed = options.some((option) => option.value === value);
  return (
    <ControlRow>
      <ControlLabel as="span" id={id}>
        {label}
      </ControlLabel>
      <SwatchRow role="group" aria-labelledby={id}>
        {options.map((option) => (
          <Swatch key={option.value} title={option.label}>
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              aria-label={option.label}
              onChange={() => onChange(option.value)}
            />
            <SwatchDot $color={option.color} />
            <Tick>
              <Icon name="check" size={14} />
            </Tick>
          </Swatch>
        ))}
        {anyColor && (
          <Swatch title="Another color">
            <input
              type="color"
              value={value}
              aria-label={`${label}, another color`}
              onChange={(event) => onChange(event.target.value)}
            />
            <SwatchDot $color={isListed ? "transparent" : value}>+</SwatchDot>
          </Swatch>
        )}
      </SwatchRow>
    </ControlRow>
  );
};
