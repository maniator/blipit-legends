import * as React from "react";

import {
  EmptyStateAction,
  EmptyStateBody,
  EmptyStateIcon,
  EmptyStateRoot,
  EmptyStateTitle,
} from "./styles";

interface EmptyStateProps {
  children?: React.ReactNode;
  panel?: boolean;
  icon?: React.ReactNode;
  title: string;
  body: string;
  onAction?: () => void;
  actionLabel?: string;
  className?: string;
  "data-testid"?: string;
}

const EmptyState: React.FunctionComponent<EmptyStateProps> = ({
  panel,
  children,
  icon,
  title,
  body,
  onAction,
  actionLabel,
  className,
  ...rest
}) => (
  <EmptyStateRoot $panel={panel} className={className} {...rest}>
    {icon !== undefined && <EmptyStateIcon>{icon}</EmptyStateIcon>}
    <EmptyStateTitle>{title}</EmptyStateTitle>
    <EmptyStateBody>{body}</EmptyStateBody>
    {onAction !== undefined && actionLabel !== undefined && (
      <EmptyStateAction type="button" onClick={onAction}>
        {actionLabel}
      </EmptyStateAction>
    )}
    {children}
  </EmptyStateRoot>
);

export default EmptyState;
