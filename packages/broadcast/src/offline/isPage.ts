/**
 * Hosts often answer a missing file with the app's own page and a 200, for instance when an old tab
 * asks for code a newer build no longer has. Saving that page under the file's name would break 3D
 * for good.
 */
export const isPage = (response: Response): boolean =>
  /^\s*text\/html/i.test(response.headers.get("content-type") ?? "");

/** Workbox plugin: such a page is never saved, and one saved earlier counts as missing. */
export const neverAPage = {
  cacheWillUpdate: async ({ response }: { response: Response }): Promise<Response | null> =>
    response.status === 200 && !isPage(response) ? response : null,
  cachedResponseWillBeUsed: async ({
    cachedResponse,
  }: {
    cachedResponse?: Response;
  }): Promise<Response | null> =>
    cachedResponse && !isPage(cachedResponse) ? cachedResponse : null,
};
