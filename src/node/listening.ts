// At which port the program listens, and who may ask there. Without a word, that's only this computer.
import { once } from "node:events";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { type AddressInfo, connect } from "node:net";
import { networkInterfaces } from "node:os";
import type { Duplex } from "node:stream";

/** The port that somebody gets who names none, and so many after that one. */
const [PORT, MORE] = [3000, 100];
const HERE = ["127.0.0.1", "::1"];

/**
 * Whether this is a name of this very computer. A page of somebody else can have one that leads here as well, and it could read the code of
 * the app through that, and all that the app's server says.
 */
export function isHere(host = ""): boolean {
  const address = `http://${host}`;
  const name = URL.canParse(address) ? new URL(address).hostname : "";
  return /^(?:(?:.+\.)?localhost|127\.0\.0\.1|\[::1\])$/.test(name);
}
const REFUSED =
  "This name isn't one of this computer. For a phone in the same network, or behind a proxy, start it with --host.";

export interface Asked {
  /** The port that somebody has named. Then it's that one or none, because they have told it to others. */
  readonly port: number | undefined;
  /** Others may ask as well: a phone in the same network, or a proxy. */
  readonly isForAll: boolean;
  /** Where the app's own server is on this computer. It may only be about to start, and we would ask ourselves if we had its port. */
  readonly theirs?: number | undefined;
}
export interface Answers {
  readonly answer: (request: IncomingMessage, response: ServerResponse) => Promise<void>;
  /** For a line that stays open. */
  readonly open: ((request: IncomingMessage, socket: Duplex, head: Buffer) => void) | undefined;
}
export interface Listening {
  /** Where somebody opens it: on this computer first, and then in the network. */
  readonly addresses: readonly string[];
  readonly close: () => void;
}

function newServer({ isForAll }: Asked, { answer, open }: Answers): Server {
  const isWelcome = ({ headers }: IncomingMessage): boolean => isForAll || isHere(headers.host);
  const server = createServer((request, response) => {
    if (!isWelcome(request)) {
      response.writeHead(403, { "content-type": "text/plain" }).end(REFUSED);
      return;
    }
    answer(request, response).catch((error: unknown) => {
      // That's no mistake of the app, so whoever sees it can tell us.
      console.error(error);
      if (!response.headersSent) {
        response.writeHead(500, { "content-type": "text/plain" });
      }
      response.end(String(error));
    });
  });
  server.on("upgrade", (request, socket, head) => {
    if (open && isWelcome(request)) {
      open(request, socket, head);
    } else {
      socket.on("error", () => undefined);
      socket.end(`HTTP/1.1 ${open ? 403 : 404} Not here\r\nConnection: close\r\n\r\n`);
    }
  });
  return server;
}
/** Whether somebody answers there already. On some systems, two programs can listen at the same port, and nobody knows whom one gets. */
const isTaken = async (port: number): Promise<boolean> => {
  const all = HERE.map(async (host) => {
    const line = connect({ port, host });
    try {
      await once(line, "connect");
      return true;
    } catch {
      return false;
    } finally {
      line.destroy();
    }
  });
  return (await Promise.all(all)).includes(true);
};
const close = (servers: readonly Server[]): void => {
  for (const one of servers) {
    one.close();
    one.closeAllConnections();
  }
};
/** Listens at this port, at all hosts together. Nothing comes back when somebody else has it. */
async function listenAt(
  port: number,
  hosts: readonly (string | undefined)[],
  make: () => Server,
): Promise<readonly Server[] | undefined> {
  if (port !== 0 && (await isTaken(port))) {
    return undefined;
  }
  const servers: Server[] = [];
  for (const host of hosts) {
    const server = make();
    // With 0, the first one gets any that is free, and the other one that same one.
    const [first] = servers;
    const own = first ? (first.address() as AddressInfo).port : port;
    try {
      await once(server.listen({ port: own, ...(host !== undefined && { host }) }), "listening");
      servers.push(server);
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === "EADDRINUSE") {
        close(servers);
        return undefined;
      }
      // Not each computer has both of its own numbers.
      if (host !== "::1") {
        throw error;
      }
    }
  }
  return servers;
}
/** Where one finds this computer in its network. */
const inNetwork = (): readonly string[] =>
  Object.values(networkInterfaces()).flatMap((all = []) =>
    all.flatMap(({ family, internal, address }) =>
      family === "IPv4" && !internal ? [address] : [],
    ),
  );

export async function listen(asked: Asked, answers: Answers): Promise<Listening> {
  const { port: named, isForAll, theirs } = asked;
  if (named !== undefined && named === theirs) {
    throw new Error(`Port ${named} is the one of the app's own server`);
  }
  const hosts = isForAll ? [undefined] : HERE;
  const ports =
    named === undefined
      ? Array.from({ length: MORE }, (_, k) => PORT + k).filter((port) => port !== theirs)
      : [named, ...(named === 0 ? [0, 0] : [])];
  for (const port of ports) {
    const servers = (await listenAt(port, hosts, () => newServer(asked, answers))) ?? [];
    const [first] = servers;
    if (first) {
      const own = (first.address() as AddressInfo).port;
      const names = ["localhost", ...(isForAll ? inNetwork() : [])];
      return {
        addresses: names.map((name) => `http://${name}:${own}`),
        close: () => close(servers),
      };
    }
  }
  throw new Error(
    named === undefined
      ? `All ports from ${PORT} on are taken. Name one that is free: --port 4321`
      : `Port ${named} is taken. Without --port, it's the next one that is free`,
  );
}
