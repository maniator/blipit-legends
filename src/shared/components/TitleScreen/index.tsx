import * as React from "react";

import Icon from "@shared/components/Icon";

import { Copy, Hero, Kicker, Tile, Title } from "./styles";

type TitleProps = {
  artwork: React.ReactNode;
  name: string;
  title: React.ReactNode;
  presenter: string;
  tagline: string;
  children: React.ReactNode;
};

/** A still from the game sits behind real, selectable text and controls. */
export function TitleScreen({ artwork, name, title, presenter, tagline, children }: TitleProps) {
  return (
    <Hero>
      {artwork}
      <Copy>
        <Kicker>{presenter}</Kicker>
        <Title aria-label={name}>{title}</Title>
        <p>{tagline}</p>
        {children}
      </Copy>
    </Hero>
  );
}

type ShortcutProps = {
  name: string;
  detail: string;
  icon: React.ReactNode;
  onClick?: () => void;
  testId: string;
};

export function Shortcut({ name, detail, icon, onClick, testId }: ShortcutProps) {
  return (
    <Tile type="button" disabled={!onClick} onClick={onClick} data-testid={testId}>
      {icon}
      <span>
        {name}
        <small>{detail}</small>
      </span>
      <Icon name="open" size={16} />
    </Tile>
  );
}
