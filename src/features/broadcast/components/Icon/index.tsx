import * as React from "react";

const PATHS = {
  play: "M7 4.5v15l12-7.5z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  skip: "M5 5v14l9-7zM16 5h3v14h-3z",
  previous: "M19 5v14l-9-7zM5 5h3v14H5z",
  replay: "M12 5V1.5L6.5 6 12 10.5V7.2a5.3 5.3 0 1 1-5.3 5.3H4.5A7.5 7.5 0 1 0 12 5z",
  manager: "M4 3h16v18H4zM6.5 5.5v13h11v-13zM8.5 8h7v2h-7zM8.5 11.5h7v2h-7zM8.5 15h4.5v2H8.5z",
  settings:
    "M4 6h7.2a2.8 2.8 0 0 1 5.6 0H20v2h-3.2a2.8 2.8 0 0 1-5.6 0H4zM4 16h1.2a2.8 2.8 0 0 1 5.6 0H20v2h-9.2a2.8 2.8 0 0 1-5.6 0H4z",
  expand:
    "M4 4h6v2.2H6.2V10H4zM14 4h6v6h-2.2V6.2H14zM4 14h2.2v3.8H10V20H4zM17.8 14H20v6h-6v-2.2h3.8z",
  shrink:
    "M7.8 4H10v6H4V7.8h3.8zM14 4h2.2v3.8H20V10h-6zM4 14h6v6H7.8v-3.8H4zM14 14h6v2.2h-3.8V20H14z",
  star: "M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7L12 17.4l-6 3.4 1.3-6.7-5-4.6 6.8-.8z",
  watch:
    "M12 5c5 0 9 4.2 10.4 7C21 14.8 17 19 12 19S3 14.8 1.6 12C3 9.2 7 5 12 5zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  float: "M3 4h18v7h-2.2V6.2H5.2v11.6H10V20H3zM12 13h9v7h-9z",
  more: "M4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4z",
  close:
    "M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z",
  sound: "M4 9v6h4l5 4.5v-15L8 9zM15.5 8.5a5 5 0 0 1 0 7v-2.3a2.5 2.5 0 0 0 0-2.4z",
  muted: "M4 9v6h4l5 4.5v-15L8 9zM15 9.4l1.4-1.4 5 5-1.4 1.4zM20 8l1.4 1.4-5 5L15 13z",
} as const;

export type IconName = keyof typeof PATHS;

const Icon: React.FunctionComponent<{ name: IconName }> = ({ name }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d={PATHS[name]} />
  </svg>
);

export default Icon;
