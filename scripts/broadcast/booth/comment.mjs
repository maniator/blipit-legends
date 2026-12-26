/**
 * Puts the photo booth's result in the run's summary and in one comment on the pull request.
 * Run by .github/workflows/photo-booth.yml.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";

import { describe, MARKER, worthALook } from "./report.mjs";

const {
  RESULT,
  PICTURES_URL,
  GITHUB_API_URL,
  GITHUB_REPOSITORY,
  GITHUB_TOKEN,
  GITHUB_STEP_SUMMARY,
  PULL_REQUEST,
} = process.env;

const { pictures, errors, beforeErrors } = existsSync(RESULT)
  ? JSON.parse(readFileSync(RESULT, "utf8"))
  : { pictures: [], errors: ["The photo booth stopped before it was done. See the run's log."] };
const body = describe(pictures, errors, PICTURES_URL, beforeErrors);
appendFileSync(GITHUB_STEP_SUMMARY, `${body}\n`);

const github = async (path, options) => {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
    ...options,
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return response.json();
};

const findComment = async () => {
  for (let page = 1; ; page++) {
    const comments = await github(`issues/${PULL_REQUEST}/comments?per_page=100&page=${page}`);
    const ours = comments.find(
      ({ body, user }) => user?.type === "Bot" && body?.startsWith(MARKER),
    );
    if (ours || comments.length < 100) return ours;
  }
};

if (PULL_REQUEST) {
  const comment = await findComment();
  const content = { body: JSON.stringify({ body }) };
  if (comment) await github(`issues/comments/${comment.id}`, { method: "PATCH", ...content });
  else if (worthALook(pictures, errors))
    await github(`issues/${PULL_REQUEST}/comments`, { method: "POST", ...content });
}
