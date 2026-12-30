// The words of the program. What they do has tests of its own, and browser/develop.spec.ts starts all of it as somebody does.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import * as esbuild from "esbuild";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App, SEVERAL } from "#node/fixture";
import { run } from "#node/program";

let app: App;
const said: string[] = [];
beforeEach(() => {
  app = new App(SEVERAL);
  for (const name of ["log", "error"] as const) {
    vi.spyOn(console, name).mockImplementation(
      (words) => void said.push(`${name}: ${String(words)}`),
    );
  }
});
afterEach(() => {
  app.end();
  said.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
const says = async (...words: readonly string[]): Promise<readonly [number, string]> => {
  const ended = await run({ esbuild: () => esbuild, words, folder: app.folder, version: "1.2.3" });
  return [ended, said.splice(0).join("\n")];
};

it("says which words it has", async () => {
  for (const words of [[], ["--help"], ["dev", "-h"]]) {
    const [ended, text] = await says(...words);
    expect([ended, text.startsWith("log: quickdraw-ui dev [http://localhost:4000]")]).toEqual([
      0,
      true,
    ]);
  }
  expect(await says("--version")).toEqual([0, "log: 1.2.3"]);
  // The page for apps has the same ones.
  const [, help] = await says("--help");
  expect(readFileSync("docs/develop.md", "utf8")).toContain(help.replace("log: ", ""));
});
it("refuses what it doesn't know, so each of these can mean something one day", async () => {
  const wrong: readonly (readonly [words: string, why: string])[] = [
    [
      "dev server.ts",
      `"server.ts" is no address of a server. One looks like http://localhost:4000`,
    ],
    ["dev localhost:4000", `"localhost:4000" is no address of a server`],
    ["dev https://localhost:4000", `"https://localhost:4000" is no address of a server`],
    ["dev http://localhost:4000/api", `"http://localhost:4000/api" is no address of a server`],
    ["dev http://localhost:4000 http://localhost:5000", "is more than that takes"],
    ["dev --port abc", `"abc" is no port`],
    ["dev --port 65536", `"65536" is no port`],
    ["dev --port", "Option '--port <value>' argument missing"],
    ["dev --open", "Unknown option '--open'"],
    ["build now", `"build now" is more than that takes`],
    ["build --port 3000", "is more than that takes"],
    ["dev --to www", "is more than that takes"],
    ["build --at-most 80KB", `"80KB" is no size in KB. One looks like 80`],
    ["build --at-most 0", `"0" is no size in KB`],
    ["start --host", "is more than that takes"],
    ["start --to www", "is more than that takes"],
    ["start www", `"www" is no address of a server`],
    ["--port 3000", "is more than that takes"],
    ["serve", `"serve" is none of its words`],
    ["constructor now", `"constructor" is none of its words`],
  ];
  for (const [words, why] of wrong) {
    const [ended, text] = await says(...words.split(" "));
    expect([ended, text], words).toEqual([1, expect.stringContaining(why)]);
    expect(text, words).toContain("quickdraw-ui build ");
  }
});
/** What it says, without the numbers. */
const inWords = (text: string): readonly string[] =>
  text.replaceAll(/\d+\.\d KB/g, "… KB").split("\n");
it("makes finished files, and says how large each page is or what is wrong", async () => {
  // Nobody can pack these letters. Without them, all pages could be as large to the tenth of a KB.
  const letters = randomBytes(9000).toString("base64url");
  app.write("src/dish.ts", `${app.read("src/dish.ts")}\nconsole.log("${letters}");`);
  const [ended, text] = await says("build");
  expect([ended, ...inWords(text)]).toEqual([
    0,
    "log: /           … KB, and … KB come later",
    "/dish/new   … KB, and … KB come later",
    "/dish/[id]  … KB, and … KB come later",
    "nowhere     … KB, and … KB come later",
  ]);
  // All pages in one file are all as large.
  app.change("src/app.ts", `() => import("./home"), "/dish/[id]": () => import("./dish")`, "home");
  app.change("src/app.ts", `() => import("./home")`, "home");
  app.change("src/app.ts", `() => import("./nowhere")`, "home");
  app.change("src/app.ts", "export const", `import home from "./home";\nexport const`);
  expect(inWords((await says("build"))[1])).toEqual([
    "log: A page needs … KB, and … KB come later.",
  ]);
  app.write("src/dish.ts", "export default {\n;");
  app.write("src/home.ts", `import "./none";\nimport "./dish";`);
  expect(await says("build")).toEqual([
    1,
    `error: src/dish.ts:2: Expected identifier but found ";"\nsrc/home.ts:1: Could not resolve "./none"`,
  ]);
});
it("fills another folder, and only when no page is larger than somebody wants", async () => {
  const [ended, text] = await says("build", "--to", "www", "--at-most", "20");
  const why = "needs … KB before it works, and --at-most says 20";
  expect([ended, ...inWords(text)]).toEqual([
    1,
    `error: quickdraw-ui: / ${why}`,
    ...["/dish/new", "/dish/[id]", "nowhere"].map((page) => `quickdraw-ui: ${page} ${why}`),
  ]);
  expect(existsSync(join(app.folder, "www"))).toBe(false);
  expect((await says("build", "--to", "www", "--at-most", "100"))[0]).toBe(0);
  expect(["www/index.html", "dist"].map((file) => existsSync(join(app.folder, file)))).toEqual([
    true,
    false,
  ]);
});
it("never listens where the app's own server is going to be", async () => {
  const [ended, text] = await says("dev", "http://localhost:4321", "--port", "4321");
  expect([ended, text]).toEqual([
    1,
    "error: quickdraw-ui: Port 4321 is the one of the app's own server. Without --port, it's the next one that is free",
  ]);
});
it("sends finished files at the port that a host names, and says when there are none", async () => {
  expect(await says("start")).toEqual([
    1,
    "error: quickdraw-ui: There is no folder dist yet. `quickdraw-ui build` makes it",
  ]);
  vi.stubEnv("PORT", "the usual one");
  app.write("www/index.html", "front");
  const [ended, text] = await says("start", "--from", "www");
  expect([ended, text.split("\n")[0]]).toEqual([
    1,
    `error: "the usual one" is no port. One looks like 3000.`,
  ]);
});
it("says in one line when there's no app to show", async () => {
  app.remove("src");
  const [ended, text] = await says("dev");
  expect(ended).toBe(1);
  expect(text).toBe(
    `error: quickdraw-ui: There is no app in ${app.folder}. It needs a src/app.ts with \`export const app = pages(...)\`, or an index.html`,
  );
});
// Without esbuild, an empty app says so in scripts/package/program.ts.
it("somebody with an older Node or an older esbuild hears what it needs", async () => {
  const start = (...before: readonly string[]): Promise<string> =>
    promisify(execFile)(process.execPath, [...before, resolve("bin/quickdraw-ui.js"), "build"], {
      cwd: app.folder,
    }).then(
      ({ stdout }) => stdout,
      ({ code, stderr }: { code: number; stderr: string }) => `${code}: ${stderr}`,
    );
  const older = `const versions = { ...process.versions, node: "20.19.0" };
Object.defineProperty(process, "versions", { value: versions });`;
  expect(await start("--import", `data:text/javascript,${encodeURIComponent(older)}`)).toBe(
    "1: quickdraw-ui needs Node 22 or newer for this, and this is 20.19.0.\n",
  );
  app.write("node_modules/esbuild/package.json", `{ "main": "main.js" }`);
  app.write("node_modules/esbuild/main.js", `exports.version = "0.25.12";`);
  expect(await start()).toBe(
    "1: quickdraw-ui needs esbuild 0.27.0 or newer for this, and this is 0.25.12: npm install --save-dev esbuild@latest\n",
  );
  app.remove("node_modules/esbuild");
  expect(await start()).toMatch(/^\S+ .* KB come later/);
});
