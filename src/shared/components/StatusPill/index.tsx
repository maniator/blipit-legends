import * as React from "react";

import Icon, { type IconName } from "@shared/components/Icon";

import { PillSpan, PillVariant } from "./styles";

const defaultLabels: Record<PillVariant, { text: string; icon?: IconName }> = {
  fresh: { text: "Fresh", icon: "check" },
  tired: { text: "Tired", icon: "warning" },
  spent: { text: "Spent", icon: "close" },
  il: { text: "IL" },
  auto: { text: "Auto" },
};

interface StatusPillProps {
  variant: PillVariant;
  label?: string;
  className?: string;
  title?: string;
}

const StatusPill: React.FunctionComponent<StatusPillProps> = ({
  variant,
  label,
  className,
  title,
}) => {
  const { text, icon } = defaultLabels[variant];
  return (
    <PillSpan $variant={variant} className={className} title={title}>
      {label === undefined && icon && <Icon name={icon} />}
      {label ?? text}
    </PillSpan>
  );
};

export default StatusPill;
