import { once } from "node:events";
import { createServer, type IncomingMessage, request as ask } from "node:http";
import { type AddressInfo, connect } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { type Answers, type Asked, isHere, listen } from "#node/listening";

const open: (() => void)[] = [];
afterEach(() => open.splice(0).forEach((close) => close()));
const answers: Answers = {
  answer: (request, response) => {
    if (request.url === "/wrong") {
      return Promise.reject(new Error("nobody knows"));
    }
    response.end(`${request.headers.host}${request.url}`);
    return Promise.resolve();
  },
  open: (_, socket) => void socket.end("HTTP/1.1 101 Yes\r\n\r\n"),
};
async function listening(asked: Partial<Asked> = {}, own = answers) {
  const { addresses, close } = await listen({ port: undefined, isForAll: false, ...asked }, own);
  open.push(close);
  return { addresses, port: Number(new URL(addresses[0] ?? "").port) };
}
/** Asks this computer by one of its numbers, and calls it by this name. */
async function says(port: number, host: string, path = "/", at = "127.0.0.1") {
  const asked = ask({ port, host: at, path, headers: { host } }).end();
  const [answer] = (await once(asked, "response")) as [IncomingMessage];
  let text = "";
  for await (const part of answer) {
    text += String(part);
  }
  return [answer.statusCode, text];
}
async function socketSays(port: number, host: string): Promise<string> {
  const socket = connect(port, "127.0.0.1");
  socket.write(
    `GET / HTTP/1.1\r\nHost: ${host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
  );
  return String((await once(socket, "data"))[0]).split("\r\n")[0] ?? "";
}

it("knows the names of this computer, and no other", () => {
  const own = [
    "localhost",
    "localhost:3000",
    "LOCALHOST",
    "dinner.localhost:3000",
    "127.0.0.1:3000",
    "[::1]:3000",
    "[::1]",
  ];
  expect(own.filter((name) => !isHere(name))).toEqual([]);
  const others = [
    ...[
      "elsewhere.test",
      "elsewhere.test:3000",
      "localhost.elsewhere.test",
      "notlocalhost",
      "localhost:3000.elsewhere.test",
    ],
    ...[
      "localhost@elsewhere.test",
      "127.0.0.1.elsewhere.test",
      "192.168.1.5:3000",
      "[fe80::1]:3000",
      "",
      "a b",
      ".localhost",
    ],
  ];
  expect(others.filter((name) => isHere(name))).toEqual([]);
  expect(isHere(undefined)).toBe(false);
});
it("answers this computer at both of its numbers, and nobody through another name", async () => {
  const { port, addresses } = await listening();
  expect(addresses).toEqual([`http://localhost:${port}`]);
  expect(await says(port, `localhost:${port}`, "/a?b")).toEqual([200, `localhost:${port}/a?b`]);
  expect(await says(port, `dinner.localhost:${port}`)).toEqual([200, `dinner.localhost:${port}/`]);
  // Not each computer has this one, and then nobody asks for it.
  await says(port, "localhost", "/", "::1").then(
    (said) => expect(said).toEqual([200, "localhost/"]),
    (error: NodeJS.ErrnoException) =>
      expect(error.code).toMatch(/EADDRNOTAVAIL|EAFNOSUPPORT|ENETUNREACH/),
  );
  // A page of somebody else can have a name that leads here.
  const [status, text] = await says(port, `elsewhere.test:${port}`);
  expect([status, String(text).includes("--host")]).toEqual([403, true]);
  expect(await socketSays(port, `localhost:${port}`)).toBe("HTTP/1.1 101 Yes");
  expect(await socketSays(port, "elsewhere.test")).toBe("HTTP/1.1 403 Not here");
});
it("with --host, a phone and a proxy can ask as well", async () => {
  const { port, addresses } = await listening({ isForAll: true });
  expect(addresses[0]).toBe(`http://localhost:${port}`);
  expect(await says(port, "3000-dinner.elsewhere.test")).toEqual([
    200,
    "3000-dinner.elsewhere.test/",
  ]);
  expect(await socketSays(port, "3000-dinner.elsewhere.test")).toBe("HTTP/1.1 101 Yes");
  // Each other address is one of this computer in its network.
  for (const address of addresses.slice(1)) {
    const { hostname, host } = new URL(address);
    expect(await says(port, host, "/", hostname)).toEqual([200, `${host}/`]);
  }
});
it("two apps at once each get a port, and one that somebody has named is taken or it fails", async () => {
  const [one, other] = [await listening(), await listening()];
  expect(one.port).toBeGreaterThanOrEqual(3000);
  expect(other.port).toBeGreaterThan(one.port);
  await expect(listening({ port: one.port })).rejects.toThrow(
    `Port ${one.port} is taken. Without --port, it's the next one that is free`,
  );
  await expect(listening({ port: one.port, isForAll: true })).rejects.toThrow("is taken");
  const free = await listening({ port: 0 });
  expect(free.port).toBeGreaterThan(0);
  expect(await says(free.port, "localhost")).toEqual([200, "localhost/"]);
});
it("nobody takes the port of the app's own server, also when that one isn't there yet", async () => {
  const { addresses, close } = await listen({ port: undefined, isForAll: false }, answers);
  close();
  const theirs = Number(new URL(addresses[0] ?? "").port);
  expect((await listening({ theirs })).port).toBeGreaterThan(theirs);
  await expect(listening({ port: theirs, theirs })).rejects.toThrow(
    `Port ${theirs} is the one of the app's own server`,
  );
});
it("a port is also taken when somebody has it at only one of the two numbers, or for all", async () => {
  for (const host of ["127.0.0.1", "0.0.0.0"]) {
    const server = createServer().listen(0, host);
    await once(server, "listening");
    open.push(() => server.close());
    const { port } = server.address() as AddressInfo;
    await expect(listening({ port })).rejects.toThrow("is taken");
  }
});
it("a mistake of ours costs one answer, and one can read it", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { port } = await listening();
  expect(await says(port, "localhost", "/wrong")).toEqual([500, "Error: nobody knows"]);
  expect(error).toHaveBeenCalledTimes(1);
  expect(await says(port, "localhost")).toEqual([200, "localhost/"]);
  error.mockRestore();
});
it("without a server behind it, a socket leads nowhere", async () => {
  const { port } = await listening({}, { ...answers, open: undefined });
  expect(await socketSays(port, "localhost")).toBe("HTTP/1.1 404 Not here");
});
