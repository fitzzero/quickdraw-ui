// Asks the server that develops as a browser does, for each line of the list of answers in docs/develop.md.
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer, request as ask, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { join, relative } from "node:path";
import * as esbuild from "esbuild";
import { afterAll, beforeAll, describe, expect, it, type TestContext, vi } from "vitest";
import { AppNow, hearsWith } from "#node/app-now";
import type { Behind } from "#node/behind";
import { Develop } from "#node/develop";
import { App, SEVERAL } from "#node/fixture";
import { CHANGES, type Made } from "#web/develop/made";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

interface Said {
  readonly status: number | undefined;
  readonly type: string | undefined;
  readonly cache: string | undefined;
  readonly text: string;
}
/** An app that somebody develops, and a server for it. */
async function develop(files: Readonly<Record<string, string>>, behind?: Behind) {
  const app = new App(files);
  const now = new AppNow({ esbuild, folder: app.folder, environment: {} });
  const hears = hearsWith(esbuild);
  const develops = new Develop({ app: now, hears: () => hears, folder: app.folder, behind });
  const server = createServer((request, response) => void develops.answer(request, response));
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  /** The path goes out as it is. `fetch` would leave out each "..". */
  const says = async (path: string, accept = "text/html", method = "GET"): Promise<Said> => {
    const headers = accept === "" ? {} : { accept };
    const asked = ask({ port, host: "127.0.0.1", path, method, headers }).end();
    const [answer] = (await once(asked, "response")) as [IncomingMessage];
    let text = "";
    for await (const part of answer) {
      text += String(part);
    }
    const { "content-type": type, "cache-control": cache } = answer.headers;
    return { status: answer.statusCode, type, cache, text };
  };
  const madeIn = (html: string): Made =>
    JSON.parse(/type="application\/json">(.*?)<\/script>/.exec(html)?.[1] ?? "{}") as Made;
  const made = async (path = "/"): Promise<Made> => madeIn((await says(path)).text);
  /** Somebody saves this. */
  const save = (file: string, from: string, to: string): boolean => {
    app.change(file, from, to);
    return now.saved(file);
  };
  /** What an open page hears next. */
  const next = async ({ id, of }: Made): Promise<Made> =>
    JSON.parse(
      (await says(`${CHANGES}?after=${id}&of=${encodeURIComponent(of)}`, "*/*")).text,
    ) as Made;
  const end = async (): Promise<void> => {
    server.close();
    server.closeAllConnections();
    await now.close();
    app.end();
  };
  return { app, now, says, made, madeIn, save, next, end };
}
type Developed = Awaited<ReturnType<typeof develop>>;
/** The same, for a single test. */
async function newApp(
  { onTestFinished }: TestContext,
  files: Readonly<Record<string, string>> = SEVERAL,
): Promise<Developed> {
  const all = await develop(files);
  onTestFinished(all.end);
  return all;
}

const [HTML, TEXT, SCRIPT] = [
  "text/html; charset=utf-8",
  "text/plain; charset=utf-8",
  "text/javascript; charset=utf-8",
];
const FOR_GOOD = "public, max-age=31536000, immutable";
const FILES = {
  ...SEVERAL,
  ...{ "public/favicon.svg": "<svg />", "public/robots.txt": "User-agent: *" },
  ...{ "public/.well-known/security.txt": "Contact: ada", "public-secret/key.txt": "secret" },
  "public/board/[id].html": `<!doctype html><title>A board</title><link rel="stylesheet" href="../../src/board.css" /><script type="module" src="../../src/board.ts"></script>`,
  "public/lab.html": "<!doctype html><title>Lab</title>",
  "src/board.css": "p { background: url(/paper.png) }",
  "src/board.ts": "document.body.append(location.pathname);",
};

describe("with the app's own server behind it", () => {
  let all: Developed;
  const heard: string[] = [];
  beforeAll(async () => {
    all = await develop(FILES, {
      answer: (request, response, isOurs) => {
        heard.push(`${request.method} ${request.url}`);
        const isThere = request.url === "/api/dishes" || request.url === "/dish/2";
        if (!isThere && isOurs) {
          return Promise.resolve("nothing");
        }
        if (request.url === "/away") {
          return Promise.resolve("away");
        }
        response.writeHead(isThere ? 200 : 404, { "content-type": "application/json" });
        response.end(isThere ? "[]" : "{}");
        return Promise.resolve("answered");
      },
      open: () => undefined,
    });
  });
  afterAll(() => all.end());

  const NOT_FOUND = { status: 404, type: TEXT, cache: "no-store", text: "Not found" };
  it.each([
    // What the program has made, or it's not there. It's never a page: that would be a script that doesn't run.
    ["/assets/changes.js", "*/*", { status: 200, type: SCRIPT, cache: "no-store" }],
    ["/assets/none.js", "*/*", NOT_FOUND],
    ["/assets/none", "text/html", NOT_FOUND],
    // A file in `public`, but no HTML.
    ["/favicon.svg", "image/*", { status: 200, type: "image/svg+xml", cache: "no-store" }],
    ["/robots.txt", "text/html", { status: 200, type: TEXT, text: "User-agent: *" }],
    ["/.well-known/security.txt", "*/*", { status: 200, text: "Contact: ada" }],
    // A page of the app, or a document of its own.
    ["/", "text/html", { status: 200, type: HTML, cache: "no-store" }],
    ["/dish/2?from=mail", "text/html,*/*;q=0.8", { status: 200, type: HTML }],
    ["/dish/S%C3%BC%C3%9F/", "text/html", { status: 200, type: HTML }],
    ["/dish/50%", "text/html", { status: 200, type: HTML }],
    ["/board/7", "text/html", { status: 200, type: HTML }],
    ["/lab", "text/html", { status: 200, type: HTML }],
    ["/lab.html", "text/html", { status: 200, type: HTML }],
    ["/dish/new.html", "text/html", { status: 200, type: HTML }],
    ["/about.html", "text/html", { status: 404, type: HTML }],
    // The app's own server, with all that it says.
    ["/api/dishes", "application/json", { status: 200, type: "application/json", text: "[]" }],
    ["/dish/2", "application/json", { status: 200, type: "application/json", text: "[]" }],
    ["/api/none", "*/*", { status: 404, type: "application/json", text: "{}" }],
    ["/away", "*/*", { status: 502, type: TEXT }],
    // An address that nobody has.
    ["/nowhere/at/all", "text/html", { status: 404, type: HTML, cache: "no-store" }],
    ["/board", "text/html", { status: 404, type: HTML }],
  ])("%s with %s", async (path, accept, is) => {
    expect(await all.says(path, accept)).toMatchObject(is);
  });
  it("no path leads out of `public`", async () => {
    for (const path of [
      ...[
        "/../package.json",
        "/%2e%2e/%2e%2e/package.json",
        "/..%2fpackage.json",
        "/..%5cpackage.json",
      ],
      ...[
        "/../public-secret/key.txt",
        "/%2e%2e/public-secret/key.txt",
        "//etc/passwd",
        "/%00",
        "/.",
      ],
      ...["http://elsewhere.test/robots.txt", `/${"a".repeat(10_000)}`, "/board/[id].html"],
    ]) {
      const { status, text } = await all.says(path, "*/*");
      expect([status, text], path).toEqual([404, "{}"]);
    }
  });
  it("what somebody sends is never a page, and whoever only wants to know gets no more", async () => {
    heard.length = 0;
    expect(await all.says("/dish/2", "text/html", "POST")).toMatchObject({
      status: 200,
      text: "[]",
    });
    expect(await all.says("/robots.txt", "*/*", "POST")).toMatchObject({ status: 404, text: "{}" });
    expect(heard).toEqual(["POST /dish/2", "POST /robots.txt"]);
    expect(await all.says("/dish/2", "text/html", "HEAD")).toMatchObject({
      ...{ status: 200, type: HTML, text: "" },
    });
  });
  it("each script and each style sheet that an HTML asks for is there, for good", async () => {
    const [page, board] = [(await all.says("/")).text, (await all.says("/board/7")).text];
    const asked = (html: string): readonly string[] =>
      Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), ([, at = ""]) => at);
    const own = [...asked(page), ...asked(board)].filter((at) => at !== `${CHANGES}.js`);
    expect(own).toHaveLength(3);
    for (const at of own) {
      const type = at.endsWith(".css") ? "text/css; charset=utf-8" : SCRIPT;
      const { status, type: is, cache, text } = await all.says(at, "*/*");
      expect([status, is, cache], at).toEqual([200, type, FOR_GOOD]);
      // A source map is there, too, with the two slashes that esbuild writes.
      const [, map = ""] = /sourceMappingURL=(\S+)/.exec(text) ?? [];
      expect(await all.says(map, "*/*")).toMatchObject({ status: 200, type: "application/json" });
    }
    // The page hears of changes before anything else of it runs.
    for (const html of [page, board]) {
      expect(html.indexOf(`<script src="${CHANGES}.js">`)).toBeLessThan(
        html.indexOf('type="module"'),
      );
      expect(html.match(/type="module"/g)).toHaveLength(1);
    }
    expect((await all.says(own.find((at) => at.endsWith(".css")) ?? "")).text).toContain(
      "/paper.png",
    );
  });
});

it.concurrent("without a server behind it, whoever takes anything gets the page as well", async (test) => {
  const { says } = await newApp(test);
  expect(await says("/dish/2", "*/*")).toMatchObject({ status: 200, type: HTML });
  expect(await says("/", "")).toMatchObject({ status: 200, type: HTML });
  expect(await says("/api/dishes", "*/*")).toMatchObject({ status: 404 });
  expect(await says("/dish/2", "application/json")).toMatchObject({ status: 404, type: TEXT });
});
it.concurrent("an open page hears of a change, and whether it has to load for that", async (test) => {
  const { app, made, save, next, says } = await newApp(test);
  const first = await made();
  expect(first).toMatchObject({ of: "", saved: "" });
  const waits = next(first);
  expect(save("src/dish.ts", "A dish", "One dish")).toBe(true);
  const second = await waits;
  expect([second.root === first.root, second.saved]).toEqual([true, "src/dish.ts"]);
  const address = second.later["src/dish.ts"] ?? "";
  expect(address).not.toBe(first.later["src/dish.ts"]);
  // Whoever is just loading still gets the files of the build before.
  for (const at of [address, first.later["src/dish.ts"] ?? ""]) {
    expect((await says(at, "*/*")).status).toBe(200);
  }
  save("src/app.ts", "/dish/new", "/dish/best");
  expect((await next(second)).root).not.toBe(first.root);
  // Whoever takes all of that back is where they began, also in the number.
  save("src/app.ts", "/dish/best", "/dish/new");
  save("src/dish.ts", "One dish", "A dish");
  expect((await next(second)).id).toBe(first.id);
  // And so is whoever starts the program again.
  const again = new AppNow({ esbuild, folder: app.folder, environment: {} });
  await again.live.now();
  expect(again.made("").id).toBe(first.id);
  await again.close();
});
it.concurrent("with a mistake, the page keeps what was right before, and hears of it in one line", async (test) => {
  const { app, made, save, next, says } = await newApp(test);
  const first = await made();
  save("src/dish.ts", `tab: "A dish"`, `tab: "A dish";`);
  const second = await next(first);
  expect(second.mistake).toMatch(/^src\/dish\.ts:5: Expected "}" but found ";"$/);
  expect([second.root, second.later]).toEqual([first.root, first.later]);
  save("src/dish.ts", `tab: "A dish";`, `tab: "A dish"`);
  expect((await next(second)).id).toBe(first.id);
  // One that only shows when the app runs. Nobody has to load for it, because it runs here first.
  save("src/app.ts", "export const app", "nobody.knows;\nexport const app");
  const third = await next(first);
  expect([third.mistake, third.root]).toEqual(["src/app.ts:3: nobody is not defined", first.root]);
  save("src/app.ts", "nobody.knows;\n", "");
  // Nobody can end the data with what stands in a mistake.
  app.write(
    "src/app.ts",
    `throw new Error("</script><script>alert(1)</script>");\n${app.read("src/app.ts")}`,
  );
  save("src/app.ts", "throw", "throw ");
  const { text } = await says("/");
  expect(text).not.toContain("alert(1)</script>");
  expect((await made()).mistake).toBe("src/app.ts:1: </script><script>alert(1)</script>");
});
it.concurrent("a mistake from the very start is all that one sees, and it's fine once that is right", async (test) => {
  const app = await newApp(test, { ...SEVERAL, "src/app.ts": `${SEVERAL["src/app.ts"]}\n}` });
  const first = await app.says("/dish/2");
  expect([first.status, app.madeIn(first.text).mistake]).toEqual([
    200,
    'src/app.ts:8: Unexpected "}"',
  ]);
  expect(first.text).not.toContain('type="module"');
  app.save("src/app.ts", "\n}", "");
  const second = await app.next(app.madeIn(first.text));
  expect([second.mistake, second.root === app.madeIn(first.text).root]).toEqual([undefined, false]);
  expect((await app.says("/nowhere")).status).toBe(404);
});
it.concurrent("only what belongs to the app begins a build, unless something is wrong", async (test) => {
  const { app, now, made, save } = await newApp(test);
  await made();
  app.write("data.sqlite", "1");
  app.write("src/notes.ts", "");
  expect(
    ["data.sqlite", "data.sqlite-wal", "src/notes.ts", "dist/index.html~"].map((one) =>
      now.saved(one),
    ),
  ).toEqual([false, false, false, false]);
  for (const one of [
    "src/dish.ts",
    "src",
    "index.html",
    "public/lab.html",
    "src/main.ts",
    ".env",
    "tsconfig.json",
  ]) {
    expect(now.saved(one), one).toBe(true);
  }
  await now.live.now();
  // One of these can be missing. But a server that writes all the time still begins nothing.
  save("src/dish.ts", "./drawing", "./sketch");
  await now.live.now();
  expect(now.live.mistake).toMatch(/^src\/dish\.ts:3: Could not resolve "\.\/sketch"/);
  expect(
    ["src/sketch.ts", "src/more", "package.json", "data.sqlite", "data.sqlite-wal"].map((one) =>
      now.saved(one),
    ),
  ).toEqual([true, true, true, false, false]);
});
it.concurrent("a package that somebody has linked counts as soon as it's another one", async (test) => {
  const parts = new App({
    "package.json": `{ "type": "module", "main": "index.ts" }`,
    "index.ts": `export const soup = "Soup";`,
  });
  test.onTestFinished(() => parts.end());
  const { app, now, made, next } = await newApp(test);
  app.link("node_modules/parts", parts.folder);
  app.change("src/dish.ts", `import Drawing`, `import { soup } from "parts";\nimport Drawing`);
  app.change("src/dish.ts", `tab: "A dish"`, "tab: soup");
  const [first, page] = [await made(), "src/dish.ts"];
  parts.change("index.ts", "Soup", "Pancakes");
  expect(now.saved(relative(app.folder, join(parts.folder, "index.ts")))).toBe(true);
  const second = await next(first);
  expect(second.root).toBe(first.root);
  expect(second.later[page]).not.toBe(first.later[page]);
  const text = (address = ""): string => Buffer.from(now.files.get(address) ?? "").toString();
  const [, soup] = /from "([^"]*\/parts-[^"]+)"/.exec(text(second.later[page])) ?? [];
  expect(text(soup)).toContain("Pancakes");
});
it.concurrent("what an app says itself counts from the moment on in which it's there", async (test) => {
  const { app, now, says, made, next } = await newApp(test);
  const first = await made();
  const write = (file: string, text: string): void => {
    app.write(file, text);
    now.saved(file);
  };
  write(
    "index.html",
    `<!doctype html><html lang="de"><title>Essen</title><div id="app"></div></html>`,
  );
  const own = await says("/dish/2");
  expect(own.text).toContain(`<html lang="de">`);
  expect(own.text).toMatch(
    /<title>Essen<\/title>[\s\S]*<script type="module" src="\/assets\/app\/main-\w+\.js"><\/script>\s*<div/,
  );
  expect((await next(first)).root).not.toBe(first.root);
  // As with Vite, where the HTML names what runs first.
  write("src/main.ts", `import { app } from "./app";\nvoid app.play(document.body);`);
  write(
    "index.html",
    `<!doctype html><div id="app"></div><script type="module" src="/src/main.ts"></script>`,
  );
  const { text } = await says("/");
  expect(text.match(/type="module"/g)).toHaveLength(1);
  const [, main = ""] = /type="module" src="([^"]+)"/.exec(text) ?? [];
  expect((await says(main, "*/*")).text).toContain(`lately("later:src/main.ts")`);
  write("public/about.html", "<!doctype html><title>About</title>");
  expect((await says("/about")).text).toContain("<title>About</title>");
  write(".env", "PUBLIC_API=https://api.test");
  write("src/dish.ts", `console.log(process.env.PUBLIC_API);\n${app.read("src/dish.ts")}`);
  await made();
  const all = Array.from(now.files.values(), (one) => new TextDecoder().decode(one));
  expect(all.filter((one) => one.includes("https://api.test"))).not.toEqual([]);
});
it.concurrent("a page already has the policy that it's going to have, and one hears of what that stops", async (test) => {
  const { app, now, says, save } = await newApp(test, {
    ...SEVERAL,
    "index.html": `<!doctype html><div id="app"></div><script>let own = 1;</script>`,
  });
  const { text } = await says("/");
  // All that this program itself puts into the page is data, and a file.
  const hash = createHash("sha256").update("let own = 1;").digest("base64");
  expect(text).toMatch(/^<!doctype html>\s*<meta http-equiv="Content-Security-Policy"/);
  expect(text).toContain(
    `content="script-src 'self' 'sha256-${hash}'; object-src 'none'; base-uri 'none'"`,
  );
  save("index.html", "<div", `<div onclick="go()"`);
  await now.live.now();
  expect(now.live.mistake).toContain(
    `index.html: a browser won't take <div onclick="go()" id="app">`,
  );
  app.write("index.html", `<!doctype html><title>One</title><p>Only words</p><div id="app"></div>`);
  now.saved("index.html");
  await now.live.now();
  expect(now.live.mistake).toBeUndefined();
});
it.concurrent("an app of one page has only its HTML, and each change of its code loads it", async (test) => {
  const { made, save, next, says } = await newApp(test, {
    "index.html": `<!doctype html><title>Dinner</title><div id="app"></div><script type="module" src="main.js"></script>`,
    "main.ts": `import { bones } from "@fitzzero/quickdraw-ui/skin";\nconsole.log("dinner", bones);`,
  });
  expect(await says("/")).toMatchObject({ status: 200, type: HTML });
  expect((await says("/")).text).toMatch(/src="\/assets\/main-\w+\.js"/);
  expect(await says("/else")).toMatchObject({ status: 404, type: HTML });
  const first = await made();
  save("main.ts", "dinner", "supper");
  const second = await next(first);
  expect(second.root).not.toBe(first.root);
  save("index.html", "Dinner", "Supper");
  expect((await next(second)).root).not.toBe(second.root);
});
it.concurrent("the address that says more counts, whether a page or a document stands there, as in the finished files", async (test) => {
  const { made } = await newApp(test, {
    ...FILES,
    ...{
      "public/dish/[id]/print.html": "<title>Print</title>",
      "public/dish/best.html": "<title>Best</title>",
    },
    "src/app.ts": (SEVERAL["src/app.ts"] ?? "").replace("/dish/new", "/board/new"),
  });
  const of = async (path: string): Promise<string> => (await made(path)).of;
  expect([await of("/board/new"), await of("/board/7")]).toEqual(["", "public/board/[id].html"]);
  expect([await of("/dish/best"), await of("/dish/7"), await of("/dish/7/print")]).toEqual([
    ...["public/dish/best.html", "", "public/dish/[id]/print.html"],
  ]);
});
it.concurrent("a document that somebody has open hears of its own code only", async (test) => {
  const { made, save, next, now } = await newApp(test, FILES);
  const board = await made("/board/7");
  expect(board.of).toBe("public/board/[id].html");
  save("src/board.ts", "pathname", "href");
  const other = await next(board);
  expect([other.of, other.root === board.root]).toEqual([board.of, false]);
  const page = await made("/");
  expect(page.root).toBe(now.made("no such document").root);
});
