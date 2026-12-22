import { test as base } from "@playwright/test";
import http from "http";
import type { AddressInfo, Socket } from "net";

export interface Cable {
  /** Where the site answers for this test. */
  url: string;
  unplug: () => Promise<void>;
  plugIn: () => Promise<void>;
}

/** Relays the site through a port of its own, which can stop answering. */
const layCable = async (site: string): Promise<Cable & { remove: () => Promise<void> }> => {
  const sockets = new Set<Socket>();
  const server = http.createServer((request, response) => {
    const relayed = http.request(
      new URL(request.url ?? "/", site),
      { method: request.method, headers: request.headers },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      },
    );
    relayed.on("error", () => response.destroy());
    response.on("close", () => relayed.destroy());
    request.pipe(relayed);
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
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
