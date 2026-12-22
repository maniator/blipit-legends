import { test as base } from "@playwright/test";
import { lookup } from "dns";
import { type AddressInfo, connect, createServer, type LookupFunction, type Socket } from "net";

export interface Cable {
  /** Where the site answers for this test. */
  url: string;
  unplug: () => Promise<void>;
  plugIn: () => Promise<void>;
}

/**
 * By default a connection skips IPv6 addresses on a machine whose only IPv6 address is its own
 * `::1`. CI is one, and there `::1` is where the site listens.
 */
const anyAddress: LookupFunction = (host, options, found) =>
  lookup(host, { ...options, hints: 0 }, found);

/** Relays the site through a port of its own, byte for byte, which can stop answering. */
const layCable = async (site: string): Promise<Cable & { remove: () => Promise<void> }> => {
  const { hostname, port: sitePort } = new URL(site);
  const sockets = new Set<Socket>();
  const server = createServer((browser) => {
    const relay = connect({ port: Number(sitePort || 80), host: hostname, lookup: anyAddress });
    for (const [from, to] of [
      [browser, relay],
      [relay, browser],
    ]) {
      sockets.add(from);
      from.pipe(to);
      from.on("error", () => to.destroy());
      from.on("close", () => {
        sockets.delete(from);
        to.destroy();
      });
    }
  });
  const listen = (port: number) =>
    new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "localhost", resolve);
    });
  await listen(0);
  const { port } = server.address() as AddressInfo;
  const unplug = async (): Promise<void> => {
    if (!server.listening) return;
    const closed = new Promise((resolve) => server.close(resolve));
    sockets.forEach((socket) => socket.destroy());
    await closed;
  };
  return {
    url: `http://localhost:${port}`,
    unplug,
    plugIn: () => (server.listening ? Promise.resolve() : listen(port)),
    remove: unplug,
  };
};

/**
 * `test` with a connection to the site that can really be cut. In Chrome 145, which CI uses,
 * `context.setOffline` stops applying to the service worker after about a second.
 */
export const test = base.extend<{ cable: Cable }>({
  cable: async ({}, use, testInfo) => {
    const cable = await layCable(testInfo.project.use.baseURL ?? "http://localhost:5173");
    await use(cable);
    await cable.remove();
  },
  baseURL: async ({ cable }, use) => use(cable.url),
});
