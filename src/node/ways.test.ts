import { once } from "node:events";
import { mkdirSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import * as esbuild from "esbuild";
import { expect, it, type TestContext, vi } from "vitest";
import { lineFor } from "#node/esbuild";
import { App, SEVERAL } from "#node/fixture";
import { valuesOf } from "#node/found";
import { type OnePage, pagesIn, type Said, saidIn, unknownIn } from "#node/ways";

vi.setConfig({ testTimeout: 60_000 });

/** An app, and what somebody hears of it. */
function newApp({ onTestFinished }: TestContext) {
  const app = new App(SEVERAL);
  onTestFinished(() => app.end());
  const says = (file = "src/app.ts"): Promise<Said> =>
    saidIn({ esbuild, folder: app.folder, define: valuesOf({}, "development") }, file);
  /** What each page says, by its path. The one that stands at all others has none. */
  const pages = async (...later: readonly string[]): Promise<ReadonlyMap<string, OnePage>> => {
    const files = { "src/soup.png": "/assets/soup-1.png" };
    const asked = { esbuild, folder: app.folder, define: valuesOf({}, "production"), files };
    const said = await pagesIn(asked, "src/app.ts", later);
    return new Map(said.pages.map((page) => [page.path ?? "nowhere", page]));
  };
  /** The mistake, in one line. */
  const mistake = (file?: string): Promise<string> =>
    says(file).then(
      () => "",
      (error: unknown) => lineFor(error, file ?? "src/app.ts"),
    );
  /** One line more in the app, and what somebody hears of it then. */
  const mistakeWith = async (line: string): Promise<string> => {
    const before = app.read("src/app.ts");
    app.write("src/app.ts", `${before}${line}\n`);
    try {
      return await mistake();
    } finally {
      app.write("src/app.ts", before);
    }
  };
  return { app, says, pages, mistake, mistakeWith };
}

it.concurrent("an app says which pages it has, and the color of its ground, without the code of any page", async (test) => {
  const { app, says } = newApp(test);
  app.write("src/dish.ts", "nobody.reads.this;");
  expect(await says()).toEqual({
    // The one that says more comes first.
    paths: ["/", "/dish/new", "/dish/[id]"],
    ground: ["#fcfbf8", "#121316"],
  });
});
it.concurrent("a look can follow from what all pages share, and when only a browser knows that, nobody guesses", async (test) => {
  const { app, says } = newApp(test);
  app.change(
    "src/app.ts",
    "skin: withoutNames(bones)",
    "skin: ({ isDim }: Shared) => (isDim ? dim : bones), start",
  );
  app.change(
    "src/app.ts",
    "export const app",
    `interface Shared { isDim: boolean }
const start = (): Shared => ({ isDim: true });
const dim = { ...bones, paper: { ...bones.paper, ground: 0x0000abff } };
export const app`,
  );
  expect((await says()).ground?.[0]).toBe("#0000ab");
  app.change("src/app.ts", "isDim: true", `isDim: matchMedia("(min-width: 1px)").matches`);
  expect(await says()).toEqual({ paths: expect.anything(), ground: undefined });
});
it.concurrent("a mistake says its line in the app's own code", async (test) => {
  const { app, mistakeWith } = newApp(test);
  expect(await mistakeWith("nobody.knows;")).toBe("src/app.ts:7: nobody is not defined");
  expect(await mistakeWith("const x = ;")).toBe(`src/app.ts:7: Unexpected ";"`);
  app.write("src/around.ts", `\nexport const all = (undefined as unknown as string[]).length;\n`);
  expect(await mistakeWith(`import { all } from "./around";\nconsole.log(all);`)).toBe(
    "src/around.ts:2: Cannot read properties of undefined (reading 'length')",
  );
});
it.concurrent("somebody can also throw what is no error, and one still reads what that was", async (test) => {
  const { mistakeWith } = newApp(test);
  const all: readonly (readonly [line: string, says: string])[] = [
    [`throw "bad";`, "bad"],
    [`await Promise.reject("bad");`, "bad"],
    ["throw { code: 5 };", "{ code: 5 }"],
    ["throw null;", "null"],
    ["throw undefined;", "undefined"],
    ["throw () => 1;", "() => 1"],
    // It can also come later, while the app still waits for something.
    [
      `setTimeout(() => { throw "late"; }); await new Promise((then) => setTimeout(then, 5000));`,
      "late",
    ],
  ];
  for (const [line, says] of all) {
    expect(await mistakeWith(line), line).toBe(`src/app.ts: ${says}`);
  }
});
it.concurrent("without an `app` in it, the line says what is missing", async (test) => {
  const { app, mistake } = newApp(test);
  const missing = "there is no `export const app = pages(...)` in it";
  app.change("src/app.ts", "export const app", "const app");
  expect(await mistake()).toBe(`src/app.ts: ${missing}`);
  app.write("src/app.ts", "export const app = { play: () => undefined };");
  expect(await mistake()).toBe(`src/app.ts: ${missing}`);
  app.write("src/app.ts", "");
  expect(await mistake()).toBe(`src/app.ts: ${missing}`);
  // In JavaScript, esbuild finds that before anything runs.
  app.write("src/app.js", "export const other = 1;");
  expect(await mistake("src/app.js")).toBe(`src/app.js: ${missing}`);
});
it.concurrent("what only a browser has belongs into src/main.ts", async (test) => {
  const { mistakeWith } = newApp(test);
  const there = "This file also runs without a browser, so that belongs into src/main.ts";
  for (const line of ["document.title;", "location.href;", "localStorage.getItem('me');"]) {
    expect(await mistakeWith(line)).toMatch(
      new RegExp(`^src/app\\.ts:7: .+\\. ${there.replaceAll(".", "\\.")}$`),
    );
  }
});
it.concurrent("an app that waits for something says so, and one that leaves something open keeps nobody", async (test) => {
  const { mistakeWith } = newApp(test);
  expect(await mistakeWith("await new Promise(() => undefined);")).toBe(
    "src/app.ts: it waits for something that never comes",
  );
  expect(await mistakeWith("setInterval(() => undefined, 10);")).toBe("");
  expect(await mistakeWith("void fetch('/api/me').catch(() => undefined);")).toBe("");
  expect(await mistakeWith("process.exit();")).toBe(
    "src/app.ts: it waits for something that never comes",
  );
});
// Not beside the others, because all of them write their file into the folder that is set here.
it("nothing is left of it afterwards, neither a line that it has opened nor its file", async (test) => {
  const { app, mistakeWith } = newApp(test);
  const own = join(app.folder, "own");
  mkdirSync(own);
  vi.stubEnv("TMPDIR", own);
  let [opened, closed] = [0, 0];
  const server = createServer((_, response) => {
    opened += 1;
    response.once("close", () => (closed += 1));
    // It never comes to an end.
    response.flushHeaders();
  });
  test.onTestFinished(() => {
    vi.unstubAllEnvs();
    server.close();
    server.closeAllConnections();
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  expect(await mistakeWith(`await fetch("http://127.0.0.1:${port}/");`)).toBe("");
  expect(opened).toBe(1);
  await expect.poll(() => closed, { timeout: 10_000 }).toBe(1);
  expect(readdirSync(own)).toEqual([]);
});

it.concurrent("each page says what stands in the tab before anybody has opened it, and which file has its code", async (test) => {
  const { app, pages } = newApp(test);
  app.change(
    "src/dish.ts",
    `tab: "A dish"`,
    "tab: ({ id, here }: { id: string; here: { path: string } }) => `${id} at ${here.path}`",
  );
  // One page can also stand in the place of another one, and then it's that one's.
  app.change(
    "src/nowhere.ts",
    "export default page;",
    `const other: Page = { tab: "Oh", show: () => page };\nexport default other;`,
  );
  const all = await pages("src/home.ts", "src/dish.ts", "src/nowhere.ts", "src/drawing.ts");
  expect(Array.from(all.values(), ({ path, file, title }) => ({ path, file, title }))).toEqual([
    { path: "/", file: "src/home.ts", title: "Dishes" },
    { path: "/dish/new", file: "src/home.ts", title: "Dishes" },
    { path: "/dish/[id]", file: "src/dish.ts", title: "[id] at /dish/%5Bid%5D" },
    { path: undefined, file: "src/nowhere.ts", title: "Not found" },
  ]);
  for (const [path, { ground, windows, unknown }] of all) {
    expect([ground, windows.length, unknown], path).toEqual([["#fcfbf8", "#121316"], 1, []]);
  }
});
it.concurrent("a picture that the code imports has the address at which a browser finds it", async (test) => {
  const { app, pages } = newApp(test);
  app.write("src/soup.png", "soup");
  app.write("src/files.d.ts", `declare module "*.png" { const a: string; export default a; }`);
  app.change("src/drawing.ts", "Says: title", `Photo: picture.wide(9).high(9), Says: title`);
  app.change("src/drawing.ts", "import { drawing,", "import { drawing, picture,");
  app.change("src/home.ts", "{ Says:", "{ Photo: { src: soup, says: soup }, Says:");
  app.change("src/home.ts", "import Drawing", `import soup from "./soup.png";\nimport Drawing`);
  const all = await pages("src/home.ts");
  expect(all.get("/")?.windows[0]?.body).toContain(`src="/assets/soup-1.png"`);
});
it.concurrent("finds a page by whichever name its file hands it out", async (test) => {
  const { app, pages } = newApp(test);
  app.change("src/dish.ts", "export default page;", "export { page as dish };");
  app.change(
    "src/app.ts",
    `() => import("./dish")`,
    `() => import("./dish").then(({ dish }) => ({ default: dish }))`,
  );
  const { "/dish/[id]": dish, "/": home } = Object.fromEntries(await pages("src/dish.ts"));
  expect(dish).toMatchObject({ file: "src/dish.ts", title: "A dish" });
  // Nobody has named the file of this one.
  expect(home).toMatchObject({ file: undefined, title: "Dishes" });
});
it.concurrent("of a page that needs a browser, nobody sees anything, and all others are there", async (test) => {
  const { app, pages } = newApp(test);
  const start = `start: () => ({ me: localStorage.getItem("me") }),\n  show:`;
  app.change("src/dish.ts", "show:", start);
  app.write(
    "src/week.ts",
    app.read("src/home.ts").replace("const page", "document.title;\nconst page"),
  );
  app.write(
    "src/call.ts",
    app
      .read("src/home.ts")
      .replace("const page", "await new Promise(() => undefined);\nconst page"),
  );
  app.change(
    "src/app.ts",
    `"/":`,
    `"/week": () => import("./week"), "/call": () => import("./call"), "/":`,
  );
  const all = await pages("src/home.ts", "src/dish.ts", "src/week.ts", "src/call.ts");
  const whyOf = (path: string): string => lineFor(all.get(path)?.unknown[0]?.why, "somewhere");
  expect(whyOf("/dish/[id]")).toMatch(/^src\/dish\.ts:5: .*(?:localStorage|'getItem')/);
  expect(whyOf("/week")).toBe("src/week.ts:5: document is not defined");
  expect(whyOf("/call")).toBe("src/app.ts: it waits for something that never comes");
  expect(all.get("/")).toMatchObject({ file: "src/home.ts", title: "Dishes", unknown: [] });
  // One line for each of them says what that means.
  expect(unknownIn([...all.values()], "src/app.ts")).toEqual([
    "src/app.ts: it waits for something that never comes. So the HTML of /call is empty until its script runs",
    expect.stringMatching(
      /^src\/dish\.ts:5: .+\. So the HTML of \/dish\/\[id\] is empty until its script runs$/,
    ),
    "src/week.ts:5: document is not defined. So the HTML of /week is empty until its script runs",
  ]);
  // What all pages share can need one as well.
  app.change("src/app.ts", "{ nowhere:", `{ start: () => ({ me: document.cookie }), nowhere:`);
  const none = [...(await pages()).values()];
  expect(none.filter(({ title, windows }) => title ?? windows[0])).toEqual([]);
  // All of them for the same reason. So that's one line, and the ones without code have their own.
  expect(unknownIn(none, "src/app.ts")).toContain(
    "src/app.ts:5: document is not defined. So the HTML of /, /dish/new, /dish/[id], nowhere is empty until its script runs",
  );
});
it.concurrent("a page can be there without its title, or without a word about it", async (test) => {
  const { app, pages } = newApp(test);
  app.change("src/dish.ts", `tab: "A dish"`, "tab: () => document.title");
  app.change("src/home.ts", "show:", "about: () => location.href, show:");
  const all = [...(await pages("src/home.ts", "src/dish.ts")).values()];
  expect(all.map(({ windows }) => windows.length)).toEqual([1, 1, 1, 1]);
  expect(unknownIn(all, "src/app.ts")).toEqual([
    "src/dish.ts:5: document is not defined. So the HTML of /dish/[id] has no title until its script runs",
    "src/home.ts:5: location is not defined. So the HTML of /, /dish/new says nothing about the page",
  ]);
});
