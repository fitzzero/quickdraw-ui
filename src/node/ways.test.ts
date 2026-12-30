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
import { type Said, saidIn } from "#node/ways";

vi.setConfig({ testTimeout: 60_000 });

/** An app, and what somebody hears of it. */
function newApp({ onTestFinished }: TestContext) {
  const app = new App(SEVERAL);
  onTestFinished(() => app.end());
  const says = (file = "src/app.ts"): Promise<Said> =>
    saidIn(esbuild, app.folder, file, valuesOf({}, "development"));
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
  return { app, says, mistake, mistakeWith };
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
