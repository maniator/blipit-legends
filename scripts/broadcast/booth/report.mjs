/** What the photo booth says about its pictures. Kept apart from the drawing so it can be tested. */

/** Marks the booth's own comment, so that the next push changes it instead of adding another. */
export const MARKER = "<!-- photo-booth -->";

/** Changed pixels from which a picture counts as changed. The same code draws the same picture. */
const LEAST_CHANGED = 20;

/**
 * @param {{ title: string, before: string | null, after: string | null, problem: string | null, changed: number }} picture
 */
export const stateOf = ({ before, after, problem, changed }) => {
  if (problem || !after) return "broken";
  if (!before) return "new";
  return changed >= LEAST_CHANGED ? "changed" : "same";
};

const titles = (pictures, state) =>
  pictures.filter((picture) => stateOf(picture) === state).map(({ title }) => title);

/** Everything that makes the check fail. How something looks never does. */
export const problemsOf = (pictures, errors) => [
  ...pictures
    .filter((picture) => stateOf(picture) === "broken")
    .map(({ title, problem }) => `${title}: ${problem ?? "could not be drawn"}`),
  ...errors,
];

/** The words that go on the pull request and in the run's summary. */
export const describe = (pictures, errors, link, beforeErrors = []) => {
  const problems = problemsOf(pictures, errors);
  const lists = [
    ["Changed", titles(pictures, "changed")],
    ["New, with nothing to compare", titles(pictures, "new")],
    ["Same as before", titles(pictures, "same")],
  ];
  return [
    MARKER,
    "### 3D photo booth",
    link &&
      worthALook(pictures, errors) &&
      `**[See the pictures before and after](${link})** (sign in to GitHub first)`,
    problems.length > 0 &&
      ["**Something is missing or did not load:**", ...problems.map((p) => `- ${p}`)].join("\n"),
    beforeErrors.length > 0 &&
      ["Trouble with the version before this change:", ...beforeErrors.map((p) => `- ${p}`)].join(
        "\n",
      ),
    ...lists.map(([label, names]) => names.length > 0 && `${label}: ${names.join(", ")}.`),
  ]
    .filter(Boolean)
    .join("\n\n");
};

/** Nobody needs to look when every picture is the same and nothing broke. */
export const worthALook = (pictures, errors) =>
  errors.length > 0 || pictures.some((picture) => stateOf(picture) !== "same");
