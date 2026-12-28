// `bun run changes`, as whoever cuts a release runs it: in a repository of its own, for a moment.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const SCRIPT = resolve("scripts/changes.ts");
const OLD =
  "# Changelog\n\nThe newest first.\n\n## [Unreleased]\n\n- **Old.** It was there before.\n";
/** Neither the repository of a git hook that runs this, nor anybody's own settings are our business here. */
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))),
  GIT_CONFIG_GLOBAL: "/dev/null",
};

let folder = "";
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "changes-"));
  mkdirSync(join(folder, "changes"));
  git(["init", "--quiet", "--initial-branch=release/2026.12.2"]);
  write("CHANGELOG.md", OLD);
  write("changes/README.md", "What goes in here.\n");
});
afterEach(() => rmSync(folder, { recursive: true }));

/** Any command of git there. A date is for a commit. */
function git(args: readonly string[], date = ""): void {
  const dates = date === "" ? {} : { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  const who = ["-c", "user.name=Ada", "-c", "user.email=ada@example.com"];
  execFileSync("git", [...who, ...args], { cwd: folder, env: { ...env, ...dates } });
}
const write = (path: string, text: string): void => writeFileSync(join(folder, path), text);
/** A pull request that went in at this hour. */
function merge(hour: number, path: string, text: string): void {
  write(path, text);
  git(["add", "."]);
  git(["commit", "--quiet", "--message", path], `2026-12-26T${hour}:00:00Z`);
}
const run = (...args: readonly string[]): string =>
  execFileSync(process.execPath, [SCRIPT, ...args], {
    ...{ cwd: folder, env, encoding: "utf8" },
    stdio: "pipe",
  });
const log = (): string => readFileSync(join(folder, "CHANGELOG.md"), "utf8");

it("puts what is new under the release, the newest first, and takes the files away", () => {
  merge(10, "changes/bars.md", "- **Bars.** They came first.\n");
  merge(12, "changes/arrows.md", "- **Arrows.** They came last.\n- `head` is gone.\n");
  run();
  const now = `# Changelog

The newest first.

## [2026.12.2]

- **Arrows.** They came last.
- \`head\` is gone.
- **Bars.** They came first.

## [Unreleased]

- **Old.** It was there before.
`;
  expect(log()).toBe(now);
  expect(readdirSync(join(folder, "changes"))).toEqual(["README.md"]);
  // A second time, there is nothing left to do.
  expect(run()).toContain("Nothing to do");
  expect(log()).toBe(now);

  // Something else goes into the same release after that, and then the next one comes.
  write("changes/late.md", "- **Late.** Just in time.");
  run();
  expect(log()).toBe(now.replace("- **Arrows", "- **Late.** Just in time.\n- **Arrows"));
  write("changes/next.md", "- **Next.** For the next one.\n");
  run("2026.12.3");
  expect(log()).toContain(
    "\n\n## [2026.12.3]\n\n- **Next.** For the next one.\n\n## [2026.12.2]\n\n- **Late",
  );
});

it("says nothing twice, in the log or in the files that wait for it", () => {
  const waiting = readdirSync("changes").filter((name) => name !== "README.md");
  const texts = ["CHANGELOG.md", ...waiting.map((name) => `changes/${name}`)];
  const lines = texts.flatMap((path) => readFileSync(path, "utf8").split("\n"));
  const says = lines.filter((line) => line.startsWith("- "));
  expect(says.filter((line, k) => says.indexOf(line) !== k)).toEqual([]);
});

it("asks which release it is when nobody says so", () => {
  git(["checkout", "--quiet", "-b", "dev"]);
  write("changes/bars.md", "- **Bars.**\n");
  expect(() => run()).toThrow("Which release is it?");
  expect(log()).toBe(OLD);
  expect(readdirSync(join(folder, "changes"))).toEqual(["README.md", "bars.md"]);
});
