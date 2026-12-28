// The script for the public page writes many files, so it must never touch a folder in which somebody has something.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

let folder = "";
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "site-"));
});
afterEach(() => rmSync(folder, { recursive: true }));
const siteInto = (to: string): ReturnType<typeof spawnSync> =>
  spawnSync(process.execPath, ["scripts/site.ts", to], { encoding: "utf8" });

it("leaves a folder alone that has somebody's file in it, and says why", () => {
  const file = join(folder, "mine.txt");
  writeFileSync(file, "mine");
  for (const to of [folder, file]) {
    const { status, stderr } = siteInto(to);
    expect(status).toBe(1);
    expect(stderr).toContain(`${to} isn't an empty folder`);
  }
  expect(readdirSync(folder)).toEqual(["mine.txt"]);
  expect(readFileSync(file, "utf8")).toBe("mine");
});
it("goes into an empty folder, and into a new one", () => {
  for (const to of [folder, join(folder, "new")]) {
    expect(siteInto(to).status).toBe(0);
    expect(readdirSync(to)).toEqual(expect.arrayContaining(["index.html", "main.js", "board"]));
  }
});
