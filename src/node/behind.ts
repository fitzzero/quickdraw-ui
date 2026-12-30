// The app's own server, behind this one. So a page finds it at its own address: nobody needs CORS, cookies work, and a cloud workspace has
// only one address to open. Whatever isn't the app's goes there as it came, also a line that stays open.
import {
  type ClientRequest,
  type IncomingMessage,
  request as ask,
  type ServerResponse,
} from "node:http";
import { type Duplex, Transform } from "node:stream";

type Headers = IncomingMessage["headers"];
/** What only counts for the line between two of them (RFC 9110, 7.6.1). */
const ONLY_HERE = [
  ...["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade"],
  ...["te", "trailer"],
];
function onward(headers: Headers): Headers {
  const own = new Set([...ONLY_HERE, ...(headers.connection ?? "").toLowerCase().split(/[\s,]+/)]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !own.has(name)));
}

/** Who has asked, behind all those that somebody in front of us has said already. Without that, a server takes all people for one. */
function askersOf({ headers, socket }: IncomingMessage): string {
  // On a line of version 6, a number of version 4 has this before it.
  const own = (socket.remoteAddress ?? "").replace(/^::ffff:/, "");
  return [headers["x-forwarded-for"], own].filter(Boolean).join(", ");
}
/**
 * Hands on what somebody sends. That server can say no before it has read all of it, as with 413, and then it closes its line. The next piece
 * would break that line, and the answer would be gone with it. So each piece waits until all that has come back by then is read.
 */
function sendOn(request: IncomingMessage, asked: ClientRequest): void {
  const waits = new Transform({
    // In between these two, Node reads whatever is there.
    transform: (part, _, then) => void setImmediate(() => setImmediate(then, undefined, part)),
  });
  request.pipe(waits).pipe(asked);
  const stop = (): void => {
    waits.unpipe(asked);
    request.unpipe(waits);
    // Whoever sends it only reads the answer once all of that has gone somewhere. And we only hear that they have gone while we read.
    request.resume();
  };
  // That server can also break off without a word.
  asked.once("close", stop);
  asked.once("response", (answer: IncomingMessage) => {
    // Another answer can begin while that server still reads.
    answer.once("end", stop);
    if ((answer.statusCode ?? 0) >= 400) {
      stop();
    }
  });
}

/** Whether somebody has answered. With "nothing", that server has nothing there, and with "away", there's none. */
export type Became = "answered" | "nothing" | "away";
/** What somebody reads then. */
export const AWAY = "Nothing answers there. Is the app's own server running?";
export interface Behind {
  /** Hands a request on. With `isOurs`, a 404 of that server is no answer, because the app has one of its own. */
  readonly answer: (
    request: IncomingMessage,
    response: ServerResponse,
    isOurs: boolean,
  ) => Promise<Became>;
  /** The same for a line that stays open, such as a socket. */
  readonly open: (request: IncomingMessage, socket: Duplex, head: Buffer) => void;
}
/** So long a page waits for a server that is just starting (again), in milliseconds, and so often it tries. */
const [PATIENCE, PAUSE] = [5000, 100];

export function behind(address: URL, patience = PATIENCE): Behind {
  // In brackets, a number of version 6 is only part of an address.
  const hostname = address.hostname.replace(/^\[|\]$/g, "");
  const to = (request: IncomingMessage, more: Headers = {}): ClientRequest => {
    const { method, url, headers } = request;
    return ask({
      ...{ hostname, port: address.port || 80, method, path: url },
      // One that has been kept from before would break when that server starts again.
      agent: false,
      headers: {
        // The name that somebody has opened stays, or a server that compares it with `Origin` refuses its own pages.
        ...{ "x-forwarded-host": headers.host, ...onward(headers), ...more },
        "x-forwarded-for": askersOf(request),
      },
    });
  };
  return {
    answer: (request, response, isOurs) =>
      new Promise((then) => {
        const until = Date.now() + patience;
        // What somebody sends along goes only once, so nobody can try that again.
        const isAgain = request.method === "GET" || request.method === "HEAD";
        const go = (): void => {
          const { "transfer-encoding": inPieces } = request.headers;
          // Node only says so by itself for some methods, and DELETE is none of them. That server couldn't read what comes then.
          const asked = to(request, inPieces && !isAgain ? { "transfer-encoding": "chunked" } : {});
          const goes = (): void => void asked.destroy();
          response.once("close", goes);
          asked.on("error", ({ code }: NodeJS.ErrnoException) => {
            response.off("close", goes);
            if (code === "ECONNREFUSED" && isAgain && Date.now() < until && !response.destroyed) {
              setTimeout(go, PAUSE);
            } else {
              then("away");
            }
          });
          asked.on("response", (answer) => {
            if (isOurs && answer.statusCode === 404) {
              answer.resume();
              then("nothing");
              return;
            }
            response.writeHead(answer.statusCode ?? 502, onward(answer.headers));
            // It can take a while until something comes, and a page wants to know that its line is open.
            response.flushHeaders();
            answer.on("error", () => response.destroy());
            answer.pipe(response);
            then("answered");
          });
          if (isAgain) {
            asked.end();
          } else {
            sendOn(request, asked);
          }
        };
        go();
      }),
    open: (request, socket, head) => {
      const { connection = "Upgrade", upgrade } = request.headers;
      const asked = to(request, { connection, upgrade });
      // Nobody else listens to it from here on, and without that, Node would end when it breaks.
      socket.on("error", () => asked.destroy());
      socket.once("close", () => asked.destroy());
      asked.on("error", () => socket.destroy());
      // That server refuses, and says why.
      asked.on("response", ({ statusCode, statusMessage }) =>
        socket.end(`HTTP/1.1 ${statusCode} ${statusMessage}\r\nConnection: close\r\n\r\n`),
      );
      asked.on("upgrade", ({ rawHeaders }, line, first) => {
        const lines = rawHeaders.flatMap((name, k) =>
          k % 2 === 0 ? [`${name}: ${rawHeaders[k + 1]}\r\n`] : [],
        );
        line.on("error", () => socket.destroy());
        line.once("close", () => socket.destroy());
        socket.once("close", () => line.destroy());
        socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join("")}\r\n`);
        line.unshift(first);
        socket.unshift(head);
        line.pipe(socket).pipe(line);
      });
      asked.end();
    },
  };
}
