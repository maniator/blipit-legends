import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

export { SrOnly } from "@blipit/broadcast/components/shared.styles";

/** Which screen is open: a part of the editor, or one player. */
export type Layout = "team" | "name" | "look" | "players" | "player";

const DESKTOP_COLUMNS: Record<Layout, ReturnType<typeof css>> = {
  name: css`
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "picture main";
  `,
  look: css`
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "picture main";
  `,
  team: css`
    grid-template-columns: 340px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    grid-template-areas: "picture main" "side main";
  `,
  players: css`
    grid-template-columns: 340px minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    grid-template-areas: "picture main" "side main";
  `,
  player: css`
    grid-template-columns: 250px minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "side picture main";
  `,
};

/** One column on an upright phone. The picture goes beside the rest where there is room. */
export const Workspace = styled.div<{ $layout: Layout }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${({ theme }) => theme.spacing.lg};
  align-items: start;

  ${mq.twoColumns} {
    ${({ $layout }) => $layout !== "players" && "grid-template-columns: 2fr 3fr;"}
  }

  ${mq.desktop} {
    gap: ${({ theme }) => theme.spacing.xl};
    ${({ $layout }) => DESKTOP_COLUMNS[$layout]}
  }
`;

const HEIGHT: Record<Layout, string> = {
  team: "250px",
  name: "210px",
  look: "210px",
  players: "0",
  player: "min(30dvh, 210px)",
};

/** Holds the one 3D picture. It is never taken away, only hidden, so that it loads once. */
export const Picture = styled.div<{ $layout: Layout }>`
  height: ${({ $layout }) => HEIGHT[$layout]};
  ${({ $layout }) => $layout === "players" && "display: none;"}

  /* Stays in view while choices scroll below it. */
  ${({ $layout }) =>
    ($layout === "look" || $layout === "player") &&
    css`
      position: sticky;
      top: 0;
      z-index: 5;
      box-shadow: 0 0 0 8px ${({ theme }) => theme.colors.bgGame};
    `}

  ${mq.twoColumns} {
    ${({ $layout }) =>
      $layout !== "players" &&
      css`
        position: sticky;
        top: ${({ theme }) => theme.spacing.sm};
        height: min(100dvh - 180px, 420px);
        box-shadow: none;
      `}
  }

  ${mq.desktop} {
    display: block;
    grid-area: picture;
    position: ${({ $layout }) =>
      $layout === "team" || $layout === "players" ? "static" : "sticky"};
    top: ${({ theme }) => theme.spacing.lg};
    height: ${({ $layout }) =>
      $layout === "team" || $layout === "players"
        ? "280px"
        : "clamp(300px, 100dvh - 390px, 560px)"};
    box-shadow: none;
  }
`;

/** Room above and below for the picture and the bars, which would cover what has focus. */
const clearOfTheBars = css`
  :is(button, input, select, a, h2) {
    scroll-margin: 240px 0 280px;
  }

  ${mq.twoColumns} {
    :is(button, input, select, a, h2) {
      scroll-margin: 16px 0 250px;
    }
  }

  ${mq.desktop} {
    :is(button, input, select, a, h2) {
      scroll-margin: 24px 0 150px;
    }
  }
`;

export const Side = styled.div`
  ${clearOfTheBars}

  &:empty {
    display: none;
  }

  ${mq.desktop} {
    grid-area: side;
  }
`;

export const Main = styled.div`
  ${clearOfTheBars}

  ${mq.desktop} {
    grid-area: main;
  }
`;

/** Lineup beside bench and pitchers, where there is room. */
export const RosterColumns = styled.div`
  ${mq.desktop} {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: ${({ theme }) => theme.spacing.xl};
    align-items: start;
  }
`;

export const StageFrame = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  height: 100%;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

export const PictureNote = styled.div`
  position: absolute;
  bottom: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textMuted};
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

/** Names a uniform, under the player who wears it. */
export const PictureCaption = styled.span<{ $side: "left" | "right" }>`
  position: absolute;
  bottom: ${({ theme }) => theme.spacing.sm};
  ${({ $side }) => $side}: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

const focusRing = css`
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const StepList = styled.ol`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  padding: 0;
  list-style: none;
`;

export const StepButton = styled.button<{ $done: boolean }>`
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.xs} 0;
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  background: transparent;
  border: none;
  border-top: 4px solid
    ${({ theme, $done }) => ($done ? theme.colors.textNavDim : theme.colors.borderCard)};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: left;
  cursor: pointer;

  &[aria-current] {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-top-color: ${({ theme }) => theme.colors.accentPrimary};
    font-weight: 700;
  }

  ${focusRing}
`;

/** A row that opens a part of the team. */
export const PartCard = styled.button`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  width: 100%;
  min-height: 60px;
  margin-bottom: ${({ theme }) => theme.spacing.s10};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s14};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;

  > span:nth-last-child(2) {
    flex: 1;
    min-width: 0;
  }

  &:hover {
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
  }

  ${focusRing}
`;

export const CardDetail = styled.span`
  display: block;
  overflow-wrap: anywhere;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.label};
  font-weight: 400;
`;

export const Chevron = styled.span`
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.xl};
`;

/** Stands out while the team can't be saved without it. */
export const FillCard = styled.div<{ $urgent: boolean }>`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.s10};
  margin-bottom: ${({ theme }) => theme.spacing.lg};
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.s14};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid
    ${({ theme, $urgent }) => ($urgent ? theme.colors.accentPrimary : theme.colors.borderForm)};
  border-radius: ${({ theme }) => theme.radii.lg};

  > p {
    flex: 1 1 160px;
    margin: 0;
    font-weight: 600;
  }
`;

export const RosterList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const RowItem = styled.li<{ $dragged?: boolean }>`
  display: flex;
  align-items: stretch;
  background: ${({ theme }) => theme.colors.bgGame};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderDark};
  opacity: ${({ $dragged }) => ($dragged ? 0.5 : 1)};
`;

export const DragHandle = styled.button`
  flex: none;
  width: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textHint};
  background: transparent;
  border: none;
  font-size: ${({ theme }) => theme.fontSizes.lg};
  cursor: grab;
  touch-action: none;

  ${focusRing}
`;

export const Grip = styled.span`
  margin-right: ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const OpenRow = styled.button<{ $short?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $short }) =>
    $short ? "30px minmax(0, 1fr) 32px" : "34px minmax(0, 1fr) 34px 14px"};
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: ${({ $short, theme }) => ($short ? theme.sizes.btnLg : "52px")};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.xs};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: transparent;
  border: none;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
  }

  &[aria-current] {
    background: ${({ theme }) => theme.colors.bgInput};
    box-shadow: inset 3px 0 ${({ theme }) => theme.colors.accentPrimary};
  }

  ${focusRing}
`;

export const RowPosition = styled.span`
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 700;
`;

export const RowName = styled.span`
  overflow-wrap: anywhere;
  font-weight: 600;
`;

export const RowNumber = styled.span`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.label};
  text-align: right;
`;

export const RowProblem = styled.span`
  color: ${({ theme }) => theme.colors.textWarn};
`;

export const PlayerNav = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const PlayerNavButton = styled.button`
  min-width: ${({ theme }) => theme.sizes.btnLg};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  cursor: pointer;

  &[aria-disabled="true"] {
    opacity: 0.4;
    cursor: not-allowed;
  }

  ${focusRing}
`;

export const TitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

export const PlayerFields = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  margin: ${({ theme }) => theme.spacing.md} 0;

  select {
    width: 100%;
  }
`;

export const PlayerColorFields = styled(PlayerFields)`
  ${mq.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

export const PlayerCheckbox = styled.label`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  min-height: ${({ theme }) => theme.sizes.btnLg};
`;

export const PlayerActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.xl};

  > button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }
`;

/** Offers to solve a position that two players have. */
export const SwapOffer = styled.div`
  display: grid;
  justify-items: start;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-bottom: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgWarnSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderWarn};
  border-radius: ${({ theme }) => theme.radii.md};
`;

export const LookTabs = styled.div`
  display: flex;
  margin-bottom: ${({ theme }) => theme.spacing.lg};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderCard};
`;

export const LookTab = styled.button`
  flex: 1;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  background: transparent;
  border: none;
  border-bottom: 3px solid transparent;
  font: inherit;
  font-weight: 600;
  cursor: pointer;

  &[aria-selected="true"] {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-bottom-color: ${({ theme }) => theme.colors.accentPrimary};
  }

  ${focusRing}
`;
