/** Links for reporting a problem: the forms in .github/ISSUE_TEMPLATE, and email. */
export const CONTACT_EMAIL = "naftali@lubin.dev";

const NEW_ISSUE_URL = "https://github.com/maniator/blipit-legends/issues/new";
/** GitHub's page with all the forms to pick from. */
export const ISSUE_FORMS_URL = `${NEW_ISSUE_URL}/choose`;

export type IssueForm = "bug_report.yml" | "wrong_play.yml" | "feature_request.yml";

const EMAIL_SUBJECT = "Bug report – BlipIt Baseball Legends";
const EMAIL_BODY = `**Describe the bug**
A clear and concise description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:

1. Go to '...'
2. Click on '....'
3. See error

**Expected behavior**
A clear and concise description of what you expected to happen.

**Screenshots**
If applicable, add screenshots to help explain your problem.

**Environment (auto-filled)**`;

/** An error message can be long, and GitHub refuses links that are too long. */
const MAX_ERROR_LENGTH = 300;

/** Drops half characters, such as an emoji cut in two: they make `encodeURIComponent` throw. */
const shorten = (error: string): string =>
  error.slice(0, MAX_ERROR_LENGTH).replace(/\p{Surrogate}/gu, "");

interface ReportFacts {
  /** The screen that the report comes from. */
  source: string;
  /** The short code of a data problem, such as DM4. */
  code?: string;
  /** The error message of a crash. */
  error?: string;
}

/** What the app knows about the problem, one fact per line. */
export const describeReport = ({ source, code, error }: ReportFacts): string =>
  [
    `- Browser/UA: ${navigator.userAgent}`,
    `- URL: ${window.location.href}`,
    `- Source: ${source}`,
    ...(code ? [`- Problem code: ${code}`] : []),
    ...(error ? [`- Error: ${shorten(error)}`] : []),
  ].join("\n");

/** GitHub fills in a form's field from the URL parameter named after the field's id. */
export const buildIssueUrl = (template: IssueForm, details?: string): string =>
  `${NEW_ISSUE_URL}?${new URLSearchParams({ template, ...(details && { details }) })}`;

export const buildReportEmailUrl = (details: string): string =>
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(EMAIL_SUBJECT)}&body=${encodeURIComponent(`${EMAIL_BODY}\n${details}`)}`;
