// The app's own server behind ours, with two real servers.
import { once } from "node:events";
import {
  createServer,
  type IncomingMessage,
  request as ask,
  type Server,
  type ServerResponse,
} from "node:http";
import { type AddressInfo, connect, type Socket } from "node:net";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { behind } from "#node/behind";

const listen = async (server: Server, port = 0): Promise<number> => {
  await once(server.listen(port, "127.0.0.1"), "listening");
  return (server.address() as AddressInfo).port;
};
const end = (server: Server): void => {
  server.close();
  server.closeAllConnections();
};
/** What the app's server has heard. */
let heard: Pick<IncomingMessage, "method" | "url" | "headers">[];
let sent: string;
function newTheirs(): Server {
  const server = createServer((request, response) => {
    const { method, url, headers } = request;
    heard.push({ method, url, headers });
    sent = "";
    request.on("data", (part: Buffer) => (sent += String(part)));
    request.on("end", () => {
      if (url === "/api/dishes?of=today") {
        response.setHeader("set-cookie", ["a=1; Path=/; HttpOnly", "b=2"]);
        response.writeHead(201, { "content-type": "application/json" }).end("[1]");
      } else if (url === "/auth/start") {
        response.writeHead(302, { location: "http://elsewhere.test/" }).end();
      } else if (url === "/lines") {
        // It opens its line, and says something only once somebody has heard of that.
        response.writeHead(200, { "content-type": "text/event-stream" }).flushHeaders();
        response.once("close", () => gone.push(url));
        lines.push((words) => response.write(words));
      } else {
        response.writeHead(404, { "x-theirs": "yes" }).end("nothing here");
      }
    });
  });
  server.on("upgrade", (request, socket: Socket) => {
    const { method, url, headers } = request;
    heard.push({ method, url, headers });
    socket.on("error", () => undefined);
    if (url !== "/socket") {
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: yes\r\n\r\nhello ",
    );
    socket.on("data", (data: Buffer) => socket.write(`echo:${String(data)}`));
  });
  return server;
}
let lines: ((words: string) => void)[];
/** Whose lines have come to their end. */
let gone: string[];
let theirs: Server;
let ours: Server;
let [at, port] = [0, 0];
beforeEach(async () => {
  [heard, lines, gone, sent] = [[], [], [], ""];
  theirs = newTheirs();
  at = await listen(theirs);
  const own = behind(new URL(`http://127.0.0.1:${at}`), 1000);
  ours = createServer((request, response) => {
    const isOurs = request.headers.accept === "text/html";
    void own.answer(request, response, isOurs).then((became) => {
      if (became !== "answered") {
        response.writeHead(became === "away" ? 502 : 404).end(`ours: ${became}`);
      }
    });
  });
  ours.on("upgrade", own.open);
  port = await listen(ours);
});
afterEach(() => [ours, theirs].forEach(end));

interface Said {
  readonly status: number | undefined;
  readonly headers: IncomingMessage["headers"];
  readonly text: string;
}
async function says(
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body = "",
): Promise<Said> {
  const asked = ask({ port, host: "127.0.0.1", method, path, headers });
  // The answer can be there before all of that is sent. When the test ends then, this line breaks, and that's no mistake.
  asked.on("error", () => undefined).end(body);
  const [answer] = (await once(asked, "response")) as [IncomingMessage];
  let text = "";
  for await (const part of answer) {
    text += String(part);
  }
  return { status: answer.statusCode, headers: answer.headers, text };
}

it("hands on what somebody asks and what comes back, each of it as it was", async () => {
  const own = {
    host: "dinner.localhost:3000",
    origin: "http://dinner.localhost:3000",
    cookie: "me=ada",
  };
  const { status, headers, text } = await says("POST", "/api/dishes?of=today", own, "some words");
  expect([status, text]).toEqual([201, "[1]"]);
  expect(headers["set-cookie"]).toEqual(["a=1; Path=/; HttpOnly", "b=2"]);
  expect(headers["content-type"]).toBe("application/json");
  // So a server that compares the two doesn't refuse its own pages.
  expect(heard).toMatchObject([
    {
      method: "POST",
      url: "/api/dishes?of=today",
      headers: { ...own, "x-forwarded-host": own.host },
    },
  ]);
  expect(sent).toBe("some words");
});
it("whatever comes in pieces arrives whole, also where Node doesn't expect any", async () => {
  for (const method of ["DELETE", "POST"]) {
    const { status } = await says(method, "/x", { "transfer-encoding": "chunked" }, "some words");
    expect([method, status, sent]).toEqual([method, 404, "some words"]);
  }
});
it("whoever stands in front of ours has said the name already", async () => {
  await says("GET", "/x", {
    host: "localhost:3000",
    "x-forwarded-host": "dinner.test",
    "x-forwarded-proto": "https",
  });
  expect(heard[0]?.headers).toMatchObject({
    ...{ host: "localhost:3000", "x-forwarded-host": "dinner.test", "x-forwarded-proto": "https" },
  });
});
it("what only counts for one line stays there", async () => {
  await says("GET", "/x", {
    connection: "keep-alive, x-own",
    "x-own": "1",
    "keep-alive": "timeout=5",
  });
  const { headers } = heard[0] ?? { headers: {} };
  expect(Object.keys(headers)).not.toEqual(expect.arrayContaining(["x-own"]));
  expect(headers["keep-alive"]).toBeUndefined();
});
it("a way to another site is the browser's, and a 404 is theirs, but for a page of the app", async () => {
  const away = await says("GET", "/auth/start", { accept: "text/html" });
  expect([away.status, away.headers.location]).toEqual([302, "http://elsewhere.test/"]);
  const none = await says("GET", "/api/none");
  expect([none.status, none.text, none.headers["x-theirs"]]).toEqual([404, "nothing here", "yes"]);
  expect(await says("GET", "/nowhere", { accept: "text/html" })).toMatchObject({
    ...{ status: 404, text: "ours: nothing" },
  });
});
it("each request has a line of its own, because one that is kept breaks when that server starts again", async () => {
  let opened = 0;
  theirs.on("connection", () => (opened += 1));
  for (const path of ["/a", "/b", "/c"]) {
    await (await fetch(`http://127.0.0.1:${port}${path}`)).text();
  }
  expect(opened).toBe(3);
});
it("a line on which something comes bit by bit is open at once", async () => {
  const asked = ask({ port, host: "127.0.0.1", path: "/lines" });
  asked.on("error", () => undefined).end();
  const [answer] = (await once(asked, "response")) as [IncomingMessage];
  expect(answer.headers["content-type"]).toBe("text/event-stream");
  lines[0]?.("data: 1\n\n");
  expect(String((await once(answer, "data"))[0])).toBe("data: 1\n\n");
  expect(gone).toEqual([]);
  // Whoever goes away is gone for that server as well.
  asked.destroy();
  await vi.waitFor(() => expect(gone).toEqual(["/lines"]));
});
it("a GET waits for a server that starts again, and whatever somebody sends goes only once", async () => {
  end(theirs);
  const get = says("GET", "/api/dishes?of=today");
  const post = await says("POST", "/api/dishes?of=today", {}, "some words");
  expect([post.status, post.text]).toEqual([502, "ours: away"]);
  theirs = newTheirs();
  await listen(theirs, at);
  expect((await get).text).toBe("[1]");
  end(theirs);
  expect(await says("GET", "/api/dishes")).toMatchObject({ status: 502, text: "ours: away" });
});
describe("a server that answers before it has read everything", () => {
  /** More than any line takes at once. */
  const MUCH = "0123456789".repeat(400_000);
  const instead = async (
    listener: (request: IncomingMessage, response: ServerResponse) => void,
  ) => {
    end(theirs);
    theirs = createServer(listener);
    await listen(theirs, at);
  };
  it("still says why, also when it closes its line right after that", async () => {
    const closes: readonly ((request: IncomingMessage, response: ServerResponse) => void)[] = [
      (_, response) => response.writeHead(413, { connection: "close" }).end("too much"),
      ({ socket }, response) =>
        response.writeHead(413, { connection: "close" }).end("too much", () => socket.destroy()),
      ({ socket }, response) =>
        response
          .writeHead(413, { connection: "close" })
          .end("too much", () => socket.resetAndDestroy()),
      // And one that reads on.
      (request, response) => {
        request.resume();
        response.writeHead(413).end("too much");
      },
    ];
    for (const listener of closes) {
      await instead(listener);
      expect(await says("POST", "/up", {}, MUCH)).toMatchObject({ status: 413, text: "too much" });
    }
    // One that says nothing at all is away.
    await instead(({ socket }) => socket.destroy());
    expect(await says("POST", "/up", {}, MUCH)).toMatchObject({ status: 502, text: "ours: away" });
  });
  it("nobody stays on the line when it breaks off, and whoever has sent it goes away", async () => {
    await instead(({ socket }) => socket.destroy());
    // A browser wants to ask more on the same line. Otherwise, ours would close it right behind the answer.
    const headers = { connection: "keep-alive" };
    const asked = ask({ port, host: "127.0.0.1", method: "POST", path: "/up", headers });
    asked.on("error", () => undefined);
    // So much that a part of it still waits in here.
    for (let k = 0; k < 10; k += 1) {
      asked.write(MUCH);
    }
    const [answer] = (await once(asked, "response")) as [IncomingMessage];
    expect(answer.statusCode).toBe(502);
    asked.destroy();
    const count = promisify(ours.getConnections.bind(ours));
    await vi.waitFor(async () => expect(await count()).toBe(0));
  });
  it("can also begin its answer and read on, and gets all of it", async () => {
    await instead((request, response) => {
      let size = 0;
      response.writeHead(200).write("reads… ");
      request.on("data", (part: Buffer) => (size += part.length));
      request.on("end", () => response.end(`${size}`));
    });
    expect((await says("POST", "/up", {}, MUCH)).text).toBe(`reads… ${MUCH.length}`);
  });
});
it("says who has asked, behind all those that somebody has said before", async () => {
  await says("GET", "/x");
  await says("GET", "/x", { "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
  await line("/socket", "echo:", "ping");
  expect(heard.map(({ headers }) => headers["x-forwarded-for"])).toEqual([
    ...["127.0.0.1", "203.0.113.7, 10.0.0.1, 127.0.0.1", "127.0.0.1"],
  ]);
});

/** Says this on a line that stays open, and gives back what comes until this is in it, or until the line ends. */
async function line(path: string, until: string, ...words: readonly string[]): Promise<string> {
  const socket = connect(port, "127.0.0.1").on("error", () => undefined);
  socket.write(
    `GET ${path} HTTP/1.1\r\nHost: app.test\r\nOrigin: http://app.test\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: abc\r\n\r\n`,
  );
  let text = "";
  const over = new Promise<void>((then) => {
    socket.on("close", () => then());
    socket.on("data", (data: Buffer) => {
      text += String(data);
      const [next] = words;
      if (text.endsWith("hello ") && next !== undefined) {
        socket.write(next);
      } else if (text.includes(until)) {
        socket.destroy();
      }
    });
  });
  await over;
  return text;
}
it("a socket goes there and back, and one that is refused says so", async () => {
  const text = await line("/socket", "echo:", "ping");
  expect(text).toMatch(/^HTTP\/1\.1 101 [\s\S]*Sec-WebSocket-Accept: yes\r\n\r\nhello echo:ping$/);
  expect(heard[0]?.headers).toMatchObject({
    ...{ host: "app.test", origin: "http://app.test", upgrade: "websocket" },
    "sec-websocket-key": "abc",
  });
  expect(await line("/other", "\r\n\r\n")).toMatch(/^HTTP\/1\.1 403 Forbidden\r\n/);
  end(theirs);
  // Nothing breaks when nobody is there, and the page tries it again.
  expect(await line("/socket", "never")).toBe("");
  expect((await says("GET", "/x")).status).toBe(502);
});
it("a line that breaks on one side ends on the other, and ours goes on", async () => {
  const socket = connect(port, "127.0.0.1");
  socket.on("error", () => undefined);
  socket.write(
    "GET /socket HTTP/1.1\r\nHost: app.test\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
  );
  await once(socket, "data");
  end(theirs);
  theirs.emit("close");
  const closed = once(socket, "close");
  socket.resetAndDestroy();
  await closed;
  theirs = newTheirs();
  await listen(theirs, at);
  expect((await says("GET", "/api/dishes?of=today")).status).toBe(201);
});
