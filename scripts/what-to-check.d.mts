export const isDocument: (file: string) => boolean;
export const whatToCheck: (files: string[]) => {
  docsOnly: boolean;
  packages: string[];
  unit: "none" | "changed" | "all";
  browser: boolean;
};
export const withUsers: (
  name: string,
  manifests?: Record<
    string,
    {
      name: string;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    }
  >,
) => string[];
