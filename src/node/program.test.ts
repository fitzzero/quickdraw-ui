// The words of the program. What they do has tests of its own, and browser/develop.spec.ts starts all of it as somebody does.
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
});
const says = async (...words: readonly string[]): Promise<readonly [number, string]> => {
  const ended = await run({ esbuild, words, folder: app.folder, version: "1.2.3" });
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
    ["serve", `"serve" is none of its words`],
  ];
  for (const [words, why] of wrong) {
    const [ended, text] = await says(...words.split(" "));
    expect([ended, text], words).toEqual([1, expect.stringContaining(why)]);
    expect(text, words).toContain("quickdraw-ui build ");
  }
});
it("says in one line when there's no app to show", async () => {
  app.remove("src");
  const [ended, text] = await says("dev");
  expect(ended).toBe(1);
  expect(text).toBe(
    `error: quickdraw-ui: There is no app in ${app.folder}. It needs a src/app.ts with \`export const app = pages(...)\`, or an index.html`,
  );
});
