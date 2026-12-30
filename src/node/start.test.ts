// `quickdraw-ui start` with a real port, alone and in front of an app's own server. What each address of a finished app gets has tests of its
// own (answers.test.ts, serve.test.ts).
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import {
  createServer,
  type IncomingMessage,
  request as ask,
  type RequestListener,
  type ServerResponse,
} from "node:http";
import { type AddressInfo, connect } from "node:net";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "#node/fixture";
import { headersFor, redirectsFor } from "#node/lists";
import { start } from "#node/start";

const HTML = { accept: "text/html,*/*;q=0.8" };
const CODE = { accept: "*/*" };

let app: App;
const open: (() => unknown)[] = [];
beforeEach(() => {
  app = new App({
    ...{ "dist/index.html": "front", "dist/dish/any.html": "a dish", "dist/404.html": "nowhere" },
    ...{ "dist/about.html": "about", "dist/assets/main-1.js": "code", "dist/robots.txt": "all" },
    "dist/_headers": headersFor(""),
    "dist/_redirects": redirectsFor(["/", "/about", "/dish/[id]"], [], "/old /about 301"),
  });
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(async () => {
  await Promise.all(open.splice(0).map((close) => close()));
  app.end();
  vi.restoreAllMocks();
});

/** The status, the words, and where it leads. */
type Said = readonly (number | string | undefined)[];
type Says = (
  path: string,
  headers: Readonly<Record<string, string>>,
  method?: string,
) => Promise<Said>;
const asks =
  (port: number): Says =>
  async (path, headers, method = "GET") => {
    const asked = ask({ port, host: "127.0.0.1", path, headers, method, agent: false }).end();
    const [answer] = (await once(asked, "response")) as [IncomingMessage];
    let text = "";
    for await (const part of answer) {
      text += String(part);
    }
    const { location } = answer.headers;
    return [answer.statusCode, text, ...(location === undefined ? [] : [location])];
  };
async function serverWith(listener: RequestListener): Promise<number> {
  const server = createServer(listener).listen(0, "127.0.0.1");
  await once(server, "listening");
  open.push(() => {
    server.close();
    server.closeAllConnections();
  });
  return (server.address() as AddressInfo).port;
}
async function starting(server?: URL): Promise<Says> {
  const { addresses, close } = await start({
    ...{ folder: app.folder, version: "1.2.3", server, port: 0 },
  });
  open.push(close);
  expect(vi.mocked(console.log).mock.lastCall).toEqual([
    `quickdraw-ui 1.2.3 sends the app at ${addresses.join(" and ")}`,
  ]);
  return asks(Number(new URL(addresses[0] ?? "").port));
}

it("sends the finished files, also to whoever knows this computer by another name", async () => {
  const says = await starting();
  expect(await says("/", { ...HTML, host: "dinner.test" })).toEqual([200, "front"]);
  expect(await says("/dish/7", CODE)).toEqual([200, "a dish"]);
  expect(await says("/assets/main-1.js", CODE)).toEqual([200, "code"]);
  expect(await says("/nowhere", HTML)).toEqual([404, "nowhere"]);
  expect(await says("/api/dishes", CODE)).toEqual([404, "Not Found"]);
  expect(await says("/api/dishes", CODE, "POST")).toEqual([405, "Method Not Allowed"]);
});
it("in front of the app's own server, each address leads to whoever has something there", async () => {
  const theirs = new Map([
    ["GET /api/dishes", "soup"],
    ["GET /dish/7", "a dish for code"],
    ["GET /auth/sign-in", "who are you?"],
    ["GET /assets/none.js", "a page for every address"],
    ["POST /dish/7", "written"],
  ]);
  const asked: string[] = [];
  const port = await serverWith(({ method, url }, response) => {
    const name = `${method} ${url}`;
    asked.push(name);
    response.writeHead(theirs.has(name) ? 200 : 404).end(theirs.get(name) ?? "nothing of theirs");
  });
  const says = await starting(new URL(`http://127.0.0.1:${port}`));
  const all: readonly (readonly [Says: Parameters<Says>, said: Said, isAsked: boolean])[] = [
    // Both have that one: a page for whoever opens it, and what code asks for.
    [["/dish/7", HTML], [200, "a dish"], false],
    [["/dish/7", CODE], [200, "a dish for code"], true],
    [["/dish/7", CODE, "POST"], [200, "written"], true],
    // Only one of them has these.
    [["/about", CODE], [200, "about"], true],
    [["/auth/sign-in", HTML], [200, "who are you?"], true],
    [["/api/dishes", CODE], [200, "soup"], true],
    [["/robots.txt", CODE], [200, "all"], false],
    [["/old", CODE], [301, "Moved Permanently", "/about"], false],
    // Nobody has these. A page is the app's own, and code gets what that server says.
    [["/nowhere", HTML], [404, "nowhere"], true],
    [["/nowhere", CODE], [404, "nothing of theirs"], true],
    // Its page in the place of a script would never run.
    [["/assets/none.js", CODE], [404, "Not Found"], false],
    // Each page still has one address.
    [["/about/", HTML], [308, "Permanent Redirect", "/about"], false],
    [["/about/", CODE], [308, "Permanent Redirect", "/about"], true],
  ];
  for (const [question, said, isAsked] of all) {
    expect(await says(...question), question.join(" ")).toEqual(said);
    expect(asked.splice(0).length > 0, question.join(" ")).toBe(isAsked);
  }
});
it("without that server, the pages are still there, and code hears that nobody answers", async () => {
  const port = await serverWith((request) => request.destroy());
  const says = await starting(new URL(`http://127.0.0.1:${port}`));
  expect(await says("/dish/7", HTML)).toEqual([200, "a dish"]);
  for (const [path, headers] of [["/api/dishes", CODE] as const, ["/nowhere", HTML] as const]) {
    expect(await says(path, headers)).toEqual([
      502,
      "Nothing answers there. Is the app's own server running?",
    ]);
  }
});
it("says what is missing: the files, or a port", async () => {
  const asked = { folder: app.folder, version: "1.2.3", server: undefined, port: 0 };
  await expect(start({ ...asked, from: "www" })).rejects.toThrow(
    "There is no folder www yet. `quickdraw-ui build` makes it",
  );
  const port = await serverWith(() => undefined);
  await expect(start({ ...asked, port })).rejects.toThrow(
    `Port ${port} is taken. Name another one: --port 4321`,
  );
  await expect(
    start({ ...asked, port: undefined, server: new URL("http://localhost:3000") }),
  ).rejects.toThrow("Port 3000 is the one of the app's own server. Name another one: --port 4321");
});

/** Starts the program as a host does, which says with PORT where it wants it. */
async function program(
  ...words: readonly string[]
): Promise<{ readonly child: ChildProcess; readonly port: number }> {
  const child = spawn(process.execPath, [resolve("bin/quickdraw-ui.js"), "start", ...words], {
    ...{
      cwd: app.folder,
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  });
  open.push(() => child.kill("SIGKILL"));
  const [said] = (await once(child.stdout ?? child, "data")) as [Buffer];
  return { child, port: Number(/http:\/\/localhost:(\d+)/.exec(String(said))?.[1]) };
}
/** Whether somebody still takes a new line there. */
const isOpen = (port: number): Promise<boolean> =>
  new Promise((then) => {
    const line = connect({ port, host: "127.0.0.1" });
    line.once("connect", () => then(true)).once("error", () => then(false));
    line.unref().end();
  });
it("when a host stops it, nobody new gets in, all others get their answer, and it ends with 0", async () => {
  const theirs: ServerResponse[] = [];
  const behind = await serverWith((_, response) => {
    response.write("half");
    theirs.push(response);
  });
  const { child, port } = await program(`http://127.0.0.1:${behind}`);
  const answer = asks(port)("/api/slow", CODE);
  const slow = await vi.waitUntil(() => theirs[0], { timeout: 5000 });
  const ended = once(child, "exit");
  child.kill("SIGTERM");
  await vi.waitUntil(async () => !(await isOpen(port)), { timeout: 5000 });
  expect(child.exitCode).toBeNull();
  slow.end(" and half");
  expect(await answer).toEqual([200, "half and half"]);
  expect(await ended).toEqual([0, null]);
});
