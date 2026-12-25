import path from "node:path";

let ROOT = import.meta.dirname;
for (let depth = 0; depth < 3; depth++) ROOT = path.dirname(ROOT);

export const repositoryPath = (...parts: string[]): string => path.resolve(ROOT, ...parts);
