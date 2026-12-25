export interface Shot {
  title: string;
  before: string | null;
  after: string | null;
  problem: string | null;
  changed: number;
}
export const MARKER: string;
export const stateOf: (picture: Shot) => "broken" | "new" | "changed" | "same";
export const problemsOf: (pictures: Shot[], errors: string[]) => string[];
export const describe: (
  pictures: Shot[],
  errors: string[],
  link?: string,
  beforeErrors?: string[],
) => string;
export const worthALook: (pictures: Shot[], errors: string[]) => boolean;
