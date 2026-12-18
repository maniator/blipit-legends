// Derive the PR counts from the human-maintained checklist. No GitHub writes.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../docs/broadcast-acceptance.md", import.meta.url));
const source = readFileSync(file, "utf8");
const rows = new Map();
const ids = new Set();
const states = ["Not Started", "In Progress", "Implemented", "Verified", "Blocked", "Accepted"];
const total = states.map(() => 0);
const anchors = new Set([...source.matchAll(/^### Record (\w+)/gm)].map((m) => m[1]));
for (const [, link] of source.matchAll(/\]\(([^)]+)\)/g)) {
  if (
    !link.startsWith("https:") &&
    !link.startsWith("#") &&
    !existsSync(resolve(dirname(file), link.split("#")[0]))
  )
    throw new Error("Missing checklist target " + link);
}
let group;
for (const line of source.split(/\r?\n/)) {
  if (line.startsWith("## ")) group = line.slice(3);
  if (!line.startsWith("| ") || line.startsWith("| ID |")) continue;
  const fields = line
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
  const [id, priority, status, , evidence] = fields;
  const ref = evidence?.match(/^\[(\w+)\]/)?.[1];
  if (
    fields.length !== 6 ||
    fields.some((cell) => !cell) ||
    !/^P[01]$/.test(priority) ||
    !states.includes(status) ||
    !/^[A-Z]+-\d+$/.test(id) ||
    !id.startsWith(group + "-") ||
    ids.has(id) ||
    !anchors.has(ref) ||
    evidence !== "[" + ref + "](#record-" + ref.toLowerCase() + ")"
  )
    throw new Error("Invalid task " + line);
  ids.add(id);
  if (!rows.has(group))
    rows.set(
      group,
      states.map(() => 0),
    );
  rows.get(group)[states.indexOf(status)]++;
  total[states.indexOf(status)]++;
}
if (!ids.size) throw new Error("No tasks found");
const fmt = ([key, counts]) => {
  const title =
    key === "Total"
      ? "**Total**"
      : "[" +
        key +
        "](https://github.com/maniator/blipit-legends/blob/codex/3d-broadcast/docs/broadcast-acceptance.md#" +
        key.toLowerCase() +
        ")";
  return "| " + [title, counts.reduce((a, b) => a + b, 0), ...counts].join(" | ") + " |";
};
process.stdout.write(
  [
    "| Workstream | Tasks | " + states.join(" | ") + " |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...[...rows].map(fmt),
    fmt(["Total", total]),
  ].join("\n") + "\n",
);
