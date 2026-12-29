// `bun run changes`, as whoever cuts a release runs it: in a repository of its own, for a moment.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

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
  ["changes", "src/twin"].forEach((one) => mkdirSync(join(folder, one), { recursive: true }));
  git(["init", "--quiet", "--initial-branch=release/2026.12.2"]);
  write("CHANGELOG.md", OLD);
  write("changes/README.md", "What goes in here.\n");
  write("package.json", '{\n  "name": "ours",\n  "version": "0.3.0"\n}\n');
  write("src/twin/made.ts", 'export const VERSION = "0.3.0";\nexport const MADE = "made";\n');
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
const read = (path: string): string => readFileSync(join(folder, path), "utf8");
const log = (): string => read("CHANGELOG.md");
/** Cuts a release out of one change with these lines. Gives its number, which stands in three places. */
function cut(release: string, lines: string): string | undefined {
  write("changes/one.md", lines);
  run(release);
  const [, number] = /"version": "(.+)"/.exec(read("package.json")) ?? [];
  expect(log()).toContain(`## [${release}], version ${number}\n\n${lines}`);
  expect(read("src/twin/made.ts")).toBe(
    `export const VERSION = "${number}";\nexport const MADE = "made";\n`,
  );
  return number;
}

it("puts what is new under the release, the newest first, and takes the files away", () => {
  merge(10, "changes/bars.md", "- **Bars.** They came first.\n");
  merge(12, "changes/arrows.md", "- **Arrows.** They came last.\n- `head` is gone.\n");
  run();
  const now = `# Changelog

The newest first.

## [2026.12.2], version 0.3.0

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
    "\n\n## [2026.12.3], version 0.3.1\n\n- **Next.** For the next one.\n\n## [2026.12.2], version 0.3.0\n\n- **Late",
  );
});

it("says nothing twice, in the log or in the files that wait for it", () => {
  const waiting = readdirSync("changes").filter((name) => name !== "README.md");
  const texts = ["CHANGELOG.md", ...waiting.map((name) => `changes/${name}`)];
  const lines = texts.flatMap((path) => readFileSync(path, "utf8").split("\n"));
  const says = lines.filter((line) => line.startsWith("- "));
  expect(says.filter((line, k) => says.indexOf(line) !== k)).toEqual([]);
});

describe("the number of a release", () => {
  const FIX = "- **Bars.** They are thinner.\n";
  const ASKS = "- **Bars.** They are gone.\n- **To change:** write `lines` for `bars`.\n";
  beforeEach(() => merge(10, "bars.ts", "export const bars = 3;\n"));

  it("goes up in the middle when an app has to change something, and else at the end", () => {
    // The first one is what stands in package.json, whatever is in it.
    expect(cut("2026.12.3", ASKS)).toBe("0.3.0");
    expect(cut("2026.12.4", FIX)).toBe("0.3.1");
    expect(cut("2026.12.5", ASKS)).toBe("0.4.0");
    expect(cut("2027.1.1", FIX)).toBe("0.4.1");
  });
  it("goes up once for a release, also when more comes into it later", () => {
    cut("2026.12.3", FIX);
    expect(cut("2026.12.4", FIX)).toBe("0.3.1");
    expect(cut("2026.12.4", "- **Dots.** One more.\n")).toBe("0.3.1");
    expect(cut("2026.12.4", ASKS)).toBe("0.4.0");
    expect(cut("2026.12.4", "- **Lines.** The last one.\n")).toBe("0.4.0");
    expect(log().match(/2026\.12\.4/g)).toHaveLength(1);
  });
  it("counts, and doesn't compare letters", () => {
    write("package.json", '{ "version": "0.9.9" }');
    cut("2026.12.3", FIX);
    expect(cut("2026.12.4", FIX)).toBe("0.9.10");
    expect(cut("2026.12.5", FIX)).toBe("0.9.11");
    expect(cut("2026.12.6", ASKS)).toBe("0.10.0");
  });
  it("is the one that somebody has written into package.json, when that is higher", () => {
    cut("2026.12.3", FIX);
    write("package.json", '{ "version": "1.0.0" }');
    expect(cut("2026.12.4", ASKS)).toBe("1.0.0");
    // From there on, `^1.0.0` takes everything up to 2.0.0.
    expect(cut("2026.12.5", FIX)).toBe("1.0.1");
    expect(cut("2026.12.6", ASKS)).toBe("2.0.0");
  });
  it("is the name of each release, once package.json has a name there", () => {
    write("package.json", '{ "version": "2026.12.3" }');
    expect(cut("2026.12.3", FIX)).toBe("2026.12.3");
    expect(cut("2026.12.4", ASKS)).toBe("2026.12.4");
    expect(cut("2027.1.1", FIX)).toBe("2027.1.1");
  });
});

it("finds each release in our own log, and package.json isn't behind the last one", () => {
  // Else the next release would get a number that npm has already, and nothing would go out.
  const headings = readFileSync("CHANGELOG.md", "utf8").match(/^## .+$/gm) ?? [];
  const known = headings.map((one) => /^## \[[\d.]+\](?:, version ([\d.]+))?$/.exec(one));
  expect(known).not.toContain(null);
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
  const last = known.find((one) => one?.[1] !== undefined)?.[1] ?? "0.0.0";
  expect(version.localeCompare(last, "en", { numeric: true })).toBeGreaterThanOrEqual(0);
});

it("asks which release it is when nobody says so", () => {
  git(["checkout", "--quiet", "-b", "dev"]);
  write("changes/bars.md", "- **Bars.**\n");
  expect(() => run()).toThrow("Which release is it?");
  expect(log()).toBe(OLD);
  expect(readdirSync(join(folder, "changes"))).toEqual(["README.md", "bars.md"]);
});
