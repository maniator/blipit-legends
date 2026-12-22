import { CODE_CACHE } from "./cacheNames";
import { isPage } from "./isPage";
import type { OfflineList } from "./offlineCopy";
import { isNewerThanPage, LIST, listIn, savedList, url } from "./offlineCopy";

const codeIn = ({ files }: OfflineList): string[] =>
  files.map((file) => file.path).filter((path) => /^assets\/broadcast\/.*\.js$/.test(path));

const savedCode = async (): Promise<Set<string>> => {
  if (typeof caches === "undefined" || !(await caches.has(CODE_CACHE))) return new Set();
  const requests = await (await caches.open(CODE_CACHE)).keys();
  return new Set(requests.map((request) => request.url));
};

/**
 * Makes sure the 3D view's code can be reached before it is imported. Some browsers (Chrome 145
 * for one) remember a failed `import()` until the page is reloaded, so trying again could never
 * work; a failed `fetch` is forgotten at once. Rejects with a TypeError when the code cannot be
 * had, like `fetch` itself.
 */
export const fetchCode = async (): Promise<void> => {
  const saved = await savedCode().catch(() => new Set<string>());
  const copy = saved.size > 0 ? await savedList().catch(() => null) : null;
  if (copy && !isNewerThanPage(copy) && codeIn(copy).every((path) => saved.has(url(path)))) return;

  let list: OfflineList | null;
  try {
    list = await listIn(await fetch(url(LIST), { cache: "no-cache" }));
  } catch (error) {
    // Out of reach, but some 3D code is on the device. Unless it is known to be an older build's,
    // it may well be all that is needed.
    if (saved.size > 0 && !(copy && isNewerThanPage(copy))) return;
    throw error;
  }
  // A development server has no list, and a newer build's list does not name this page's files.
  if (!list || isNewerThanPage(list)) return;
  await Promise.all(
    codeIn(list).map(async (path) => {
      const response = await fetch(url(path));
      // A server may answer for a missing file with the app's page. The status goes last, where
      // the usage reports look for it.
      const status = isPage(response) ? 404 : response.status;
      if (status >= 400) throw new TypeError(`${path}: not on the server (${status})`);
      await response.arrayBuffer();
    }),
  );
};
