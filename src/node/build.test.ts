// The finished files, for the app of docs/develop.md and for some that have more. browser/finished.spec.ts opens them.
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as esbuild from "esbuild";
import { afterEach, expect, it, vi } from "vitest";
import { type Built, buildApp } from "#node/build";
import { linesFor } from "#node/esbuild";
import { App, SEVERAL } from "#node/fixture";
import { filesOn } from "../../scripts/examples";

// Each of these builds an app, and also asks it which pages it has.
vi.setConfig({ testTimeout: 60_000 });

const DOCS = filesOn(readFileSync("docs/develop.md", "utf8"));
const SMALL = filesOn(readFileSync("README.md", "utf8"));
let app: App;
const apps: App[] = [];
afterEach(() => apps.splice(0).forEach((one) => one.end()));
const begin = (files: Readonly<Record<string, string>>): void => {
  app = new App(files);
  apps.push(app);
};
const build = (environment: Readonly<Record<string, string>> = {}): Promise<Built> =>
  buildApp({ esbuild, folder: app.folder, environment });
const mistakes = (): Promise<readonly string[]> =>
  build().then(
    () => [],
    (error: unknown) => linesFor(error, "quickdraw-ui"),
  );
/** All files in there, by their paths. */
const made = (): readonly string[] =>
  readdirSync(join(app.folder, "dist"), { recursive: true })
    .map((path) => String(path).replaceAll("\\", "/"))
    .filter((path) => statSync(join(app.folder, "dist", path)).isFile())
    .sort();
const text = (file: string): string => app.read(`dist/${file}`);
/** What a page asks for, and in which kind of element. */
const askedBy = (html: string): readonly string[] =>
  Array.from(
    text(html).matchAll(/<(script|link)\b[^>]*?\s(?:src|href)="(\/[^"]*)"/g),
    ([, tag, address]) => `${tag} ${address}`,
  );

/** What stands in the browser's tab before any script runs. */
const titleOf = (file: string): string | undefined =>
  /<title[^>]*>(.*?)<\/title>/.exec(text(file))?.[1];

it("makes files of the app in the docs, and each address in there has one", async () => {
  begin(DOCS);
  const { pages, doubts } = await build();
  expect(doubts).toEqual([]);
  expect(made().filter((file) => !file.startsWith("assets/"))).toEqual([
    ...["404.html", "_headers", "_redirects", "about.html", "dish/any.html", "index.html"],
  ]);
  expect(["index.html", "about.html", "dish/any.html", "404.html"].map(titleOf)).toEqual([
    ...["Dishes", "About", "A dish", "Not found"],
  ]);
  expect(text("_redirects")).toBe("/dish/:a /dish/any 200\n");
  const asked = askedBy("index.html");
  expect(asked).toEqual([
    expect.stringMatching(/^script \/assets\/main-\w+\.js$/),
    // What both scripts share. A browser would only hear of it once it has the first one.
    expect.stringMatching(/^link \/assets\/chunk-\w+\.js$/),
  ]);
  asked.forEach((one) => expect(made()).toContain(one.split(" /")[1]));
  expect(text("index.html")).toContain("light-dark(#fcfbf8, #121316)");
  // What only somebody who develops needs is in none of them.
  const all = made().map(text).join("\n");
  expect(all).not.toMatch(/lately|develops|quickdraw-ui-made/);
  // All pages stand in one file, so each of them needs as much. docs/develop.md says how much that is.
  expect(pages.map(({ page }) => page)).toEqual(["/", "/about", "/dish/[id]", "nowhere"]);
  const [{ first, later } = { first: 0, later: 0 }] = pages;
  expect(new Set(pages.map((one) => `${one.first} ${one.later}`)).size).toBe(1);
  const says = /needs (\S+) KB, and (\S+) KB come later/.exec(
    readFileSync("docs/develop.md", "utf8"),
  );
  expect(Math.abs(first - Number(says?.[1])), `it's ${first.toFixed(1)}`).toBeLessThan(4);
  expect(Math.abs(later - Number(says?.[2])), `it's ${later.toFixed(1)}`).toBeLessThan(2);
});
/** A page with this much more in it: random letters, which nobody can pack. */
const heavy = (page: string, letters: number): string =>
  `${page}\nconsole.log("${randomBytes(letters).toString("base64url").slice(0, letters)}");`;
it("each page names its own code, and nobody downloads that of another one", async () => {
  begin({ ...SEVERAL, "src/dish.ts": heavy(SEVERAL["src/dish.ts"] ?? "", 30_000) });
  const { pages } = await build();
  const codeOf = (page: string): string =>
    made().find((file) => new RegExp(`^assets/${page}-\\w+\\.js$`).test(file)) ?? "none";
  const all = ["home", "dish", "nowhere"].map(codeOf);
  const namesOf = (file: string): readonly boolean[] =>
    all.map((one) => text(file).includes(`/${one}"`));
  expect(["index.html", "dish/new.html", "dish/any.html", "404.html"].map(namesOf)).toEqual([
    ...[
      [true, false, false],
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ],
  ]);
  // What only another page needs is no part of what comes later: it comes when somebody goes there.
  const [home, own, dish] = pages.map(({ first, later }) => [first, later] as const);
  expect([home, pages[3]?.later]).toEqual([own, home?.[1]]);
  const more = (dish?.[0] ?? 0) - (home?.[0] ?? 0);
  expect([more > 20, more < 25]).toEqual([true, true]);
  expect(dish?.[1]).toBe(home?.[1]);
});
it("every script that a page begins with is named in its HTML, with all that it imports", async () => {
  begin(SEVERAL);
  await build();
  for (const file of made().filter((one) => one.endsWith(".html"))) {
    const named = askedBy(file).map((one) => one.replace(/^\w+ /, ""));
    for (const address of named) {
      const imports = text(address.slice(1)).matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g);
      for (const [, one] of imports) {
        expect(named, `${file} → ${address}`).toContain(`/assets/${one}`);
      }
    }
    expect(new Set(named).size, file).toBe(named.length);
  }
});
it("a page that needs a browser for its title has none in its HTML, and one line says why", async () => {
  begin({
    ...SEVERAL,
    "src/dish.ts": (SEVERAL["src/dish.ts"] ?? "").replace(
      "show:",
      "start: () => ({ me: document.cookie }), show:",
    ),
    "src/nowhere.ts": (SEVERAL["src/nowhere.ts"] ?? "").replace(
      `tab: "Not found"`,
      `tab: "Not <b>here</b> & now"`,
    ),
  });
  expect((await build()).doubts).toEqual([
    "src/dish.ts:5: document is not defined. So the HTML of /dish/[id] has no title until its script runs",
  ]);
  expect(["dish/any.html", "404.html"].map(titleOf)).toEqual([
    "",
    "Not &lt;b>here&lt;/b> &amp; now",
  ]);
  // With an HTML of its own, what stands in there stays.
  app.write(
    "index.html",
    `<!doctype html><title lang="de">Essen</title><div id="app"><svg><title>A pan</title></svg></div>`,
  );
  await build();
  expect(["dish/any.html", "index.html"].map(titleOf)).toEqual(["Essen", "Dishes"]);
  expect(text("index.html")).toContain("<title>A pan</title>");
  app.write("index.html", `<!doctype html><div id="app"><svg><title>A pan</title></svg></div>`);
  await build();
  expect(titleOf("index.html")).toBe("Dishes");
  expect(text("index.html")).toContain("<title>A pan</title>");
});
it("the app's own lines get into both lists, and one hears of those that nobody can read", async () => {
  const many = Array.from({ length: 101 }, (_, k) => `/a${k}/:b /about 301`);
  begin({
    ...SEVERAL,
    "public/_headers": "/*\n  ! Referrer-Policy\n/sw.js\n  Cache-Control: no-cache",
    "public/_redirects": ["/old /dish/new 301", "/api/* https://api.test/:splat 200", ...many].join(
      "\n",
    ),
    ...{ "public/robots.txt": "Allow: /", "public/board/[id].html": "<title>A board</title>" },
  });
  expect((await build()).doubts).toEqual([
    "public/_redirects: no host can do what this says: /api/* https://api.test/:splat 200",
    `_redirects: Cloudflare reads 100 lines from the first one with a ":" or a "*" on, and leaves out the last 4, from "/a100/:b /about 301" on`,
  ]);
  expect(text("_redirects").split("\n").at(0)).toBe("/old /dish/new 301");
  expect(text("_redirects")).toMatch(
    /\n\/dish\/new \/dish\/new 200\n\/board\/:a \/board\/any 200\n\/dish\/:a \/dish\/any 200\n$/,
  );
  expect(text("_headers")).not.toContain("Referrer-Policy");
  expect(text("_headers")).toMatch(
    /\/assets\/\*\n {2}Cache-Control: .*immutable\n\/sw\.js\n {2}Cache-Control: no-cache\n$/,
  );
  // A page at the first part of an address takes no file its place.
  app.change("src/app.ts", `"/dish/[id]":`, `"/[name]":`);
  app.write("public/_redirects", "");
  await build();
  expect(text("_redirects")).toBe(
    "/robots.txt /robots.txt 200\n/board/:a /board/any 200\n/:a /any 200\n",
  );
});
it("the app's own file for that runs first, also when its package.json says that nothing in it does", async () => {
  const main = `import { app } from "./app";\napp.play(document.getElementById("own")!);\nconsole.log("It runs");`;
  begin({
    ...SEVERAL,
    "package.json": `{ "type": "module", "sideEffects": false }`,
    "src/main.ts": main,
  });
  await build();
  const [first = ""] = askedBy("index.html");
  expect(text(first.replace("script /", ""))).toContain("It runs");
  // An HTML of its own can name it, and then it's in there once.
  app.write(
    "index.html",
    `<!doctype html><title>Dinner</title><div id="own"></div>\n<script type="module" src="src/main.js"></script>`,
  );
  await build();
  expect(text("index.html").match(/<script/g)).toHaveLength(1);
  expect(askedBy("index.html").find((one) => one.startsWith("script"))).toBe(first);
});
it("only values that are for everybody are in the files", async () => {
  begin({
    ...SEVERAL,
    "src/main.ts": `console.log(process.env.PUBLIC_API, process.env.NEXT_PUBLIC_ID, process.env.SECRET, process.env.NODE_ENV, process.env);
import("./app");`,
    ".env": "SECRET=not-for-you\nPUBLIC_API=https://api.elsewhere.test\nNEXT_PUBLIC_ID=twelve",
  });
  await build({ PUBLIC_API: "https://api.example.test", HOME: "/home/somebody" });
  const all = made().map(text).join("\n");
  ["https://api.example.test", "twelve", "production"].forEach((one) => expect(all).toContain(one));
  for (const one of ["not-for-you", "api.elsewhere", "/home/somebody", app.folder]) {
    expect(all).not.toContain(one);
  }
});
it("what lies in `public` goes along, and an HTML file in there is a document of its own", async () => {
  const board = `<!doctype html><title>A board</title><link rel="stylesheet" href="../../src/board.css">
<img src="/paper.svg"><script type="module" src="../../src/board.ts"></script>`;
  begin({
    ...SEVERAL,
    ...{
      "public/robots.txt": "Allow: /",
      "public/.well-known/a/b": "c",
      "public/paper.svg": "<svg/>",
    },
    ...{ "public/board/[id].html": board, "public/404.html": "Nobody ever sees this one" },
    "src/board.css": `body { background: url("/paper.svg"), url("./ink.png"); }`,
    ...{ "src/ink.png": "ink", "src/board.ts": `import("./later");\nconsole.log("board");` },
    "src/later.ts": `console.log("later");`,
  });
  await build();
  expect(made()).toEqual(expect.arrayContaining(["robots.txt", ".well-known/a/b", "paper.svg"]));
  const asked = askedBy("board/any.html");
  expect(made()).not.toContain("board/[id].html");
  expect(asked).toEqual([
    expect.stringMatching(/^link \/assets\/board-\w+\.css$/),
    expect.stringMatching(/^script \/assets\/board-\w+\.js$/),
  ]);
  const [style = "", ink = ""] = [
    /^link \/(\S+)/.exec(asked[0] ?? "")?.[1],
    made().find((file) => /^assets\/ink-\w+\.png$/.test(file)),
  ];
  expect(text(style).replaceAll('"', "")).toContain(`url(/paper.svg),url(/${ink})`);
  // A host sends this one for each address that it doesn't have, so it's always the app's.
  expect(titleOf("404.html")).toBe("Not found");
  app.write("public/index.html", "<title>The front</title>");
  await build();
  expect([text("index.html"), text("404.html").includes("/assets/main-")]).toEqual([
    "<title>The front</title>",
    true,
  ]);
});
it("one page without addresses is its index.html, and nothing stands in for what isn't there", async () => {
  begin(SMALL);
  const { pages } = await build();
  expect(made().filter((file) => !file.startsWith("assets/"))).toEqual(["_headers", "index.html"]);
  expect(askedBy("index.html")[0]).toMatch(/\/assets\/main-\w+\.js$|\/assets\/chunk-/);
  expect(pages.map(({ page, first, later }) => [page, first > 40, later > 20])).toEqual([
    ["/", true, true],
  ]);
  begin({ "index.html": "<!doctype html><title>Only words</title>" });
  expect(await build()).toEqual({ pages: [{ page: "/", first: 0, later: 0 }], doubts: [] });
  expect(made()).toEqual(["_headers", "index.html"]);
  expect(text("index.html")).toBe("<!doctype html><title>Only words</title>");
});

it("a folder with something else in it stays", async () => {
  begin({
    ...SEVERAL,
    "dist/server.js": "compiled",
  });
  expect(await mistakes()).toEqual([
    "quickdraw-ui: dist/ has something in it, but no index.html. So that isn't from here, and it stays. Take it away first",
  ]);
  expect(made()).toEqual(["server.js"]);
  // One of ours is emptied, also when somebody has put something into it.
  app.write("dist/index.html", "old");
  app.write("dist/assets/main-OLD.js", "old");
  app.write("dist/.git/HEAD", "ref: refs/heads/pages");
  await build();
  expect(made()).not.toEqual(expect.arrayContaining(["server.js"]));
  expect(made().filter((file) => file.includes("OLD"))).toEqual([]);
  expect(text("index.html")).not.toBe("old");
  // Whoever publishes the folder with git keeps what they have published.
  expect(text(".git/HEAD")).toBe("ref: refs/heads/pages");
});
it("an app without a page at its very front still knows its own folder", async () => {
  begin(SEVERAL);
  await build();
  // As for one below a folder of a site.
  app.change("src/app.ts", `"/":`, `"/shop":`);
  await build();
  expect(made().filter((file) => file.endsWith(".html"))).toEqual([
    ...["404.html", "dish/any.html", "dish/new.html", "shop.html"],
  ]);
  await build();
  expect(made()).toContain("shop.html");
});
it("with a mistake it says all of them, and what was there before stays", async () => {
  begin(SEVERAL);
  await build();
  const before = made();
  app.write("src/dish.ts", "export default {\n;");
  app.write(
    "src/home.ts",
    `import { nothing } from "./drawing";\nimport "./none";\nexport default nothing;`,
  );
  expect(await mistakes()).toEqual([
    `src/dish.ts:2: Expected identifier but found ";"`,
    `src/home.ts:2: Could not resolve "./none"`,
  ]);
  expect(made()).toEqual(before);
  // One that only shows when it runs.
  begin(SEVERAL);
  app.change("src/app.ts", "export const app", "document.title;\nexport const app");
  expect(await mistakes()).toEqual([
    "src/app.ts:3: document is not defined. This file also runs without a browser, so that belongs into src/main.ts",
  ]);
  expect(existsSync(join(app.folder, "dist"))).toBe(false);
});
it("says what could be a mistake, although it works", async () => {
  begin(SEVERAL);
  app.change(
    "src/app.ts",
    "export const app",
    "if (typeof app === 'nothing') console.log();\nexport const app",
  );
  expect((await build()).doubts).toEqual([
    expect.stringMatching(
      /^src\/app\.ts:3: The "typeof" operator will never evaluate to "nothing"/,
    ),
  ]);
});
