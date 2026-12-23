interface Suite {
  title: string;
  file: string;
  specs?: { title: string; file: string; tests: { projectName: string }[] }[];
  suites?: Suite[];
}

export const listTests: (report: { suites: Suite[] }) => string[];
export const deal: (lines: string[], part?: string) => string[];
