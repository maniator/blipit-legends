import * as React from "react";

import {
  EmptyStateAction,
  EmptyStateBody,
  EmptyStateIcon,
  EmptyStateRoot,
  EmptyStateTitle,
} from "./styles";

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  body: string;
  onAction?: () => void;
  actionLabel?: string;
  className?: string;
  "data-testid"?: string;
}

const EmptyState: React.FunctionComponent<EmptyStateProps> = ({
  icon,
  title,
  body,
  onAction,
  actionLabel,
  className,
  ...rest
}) => (
  <EmptyStateRoot className={className} {...rest}>
    {icon !== undefined && <EmptyStateIcon>{icon}</EmptyStateIcon>}
    <EmptyStateTitle>{title}</EmptyStateTitle>
    <EmptyStateBody>{body}</EmptyStateBody>
    {onAction !== undefined && actionLabel !== undefined && (
      <EmptyStateAction type="button" onClick={onAction}>
        {actionLabel}
      </EmptyStateAction>
    )}
  </EmptyStateRoot>
);

export default EmptyState;
