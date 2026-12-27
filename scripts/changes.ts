// Puts the files in changes/ into CHANGELOG.md, under a heading for the release, the newest first, and takes them
// away. Whoever cuts a release runs it, on the release's branch or with its name: bun run changes 2026.12.2
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const LOG = "CHANGELOG.md";
const FOLDER = "changes";

const git = (...args: readonly string[]): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
/** When a file has come into this branch. One that isn't in there yet is the newest. */
const cameAt = (path: string): number =>
  Number(git("log", "-1", "--diff-filter=A", "--format=%ct", "--", path) || Number.MAX_VALUE);
const releaseOf = (branch: string): string | undefined => /^release\/(.+)$/.exec(branch)?.[1];

/** The log with new lines under the heading of this release, in front of all that stands there. */
function withLines(log: string, release: string, lines: string): string {
  const heading = `## [${release}]\n\n`;
  const known = log.indexOf(heading);
  if (known !== -1) {
    const at = known + heading.length;
    return `${log.slice(0, at)}${lines}\n${log.slice(at)}`;
  }
  const first = log.search(/^## /m);
  return `${log.slice(0, first)}${heading}${lines}\n\n${log.slice(first)}`;
}

const files = (existsSync(FOLDER) ? readdirSync(FOLDER) : [])
  .filter((name) => name.endsWith(".md") && name !== "README.md")
  .map((name) => `${FOLDER}/${name}`);
const release = process.argv[2] ?? releaseOf(git("branch", "--show-current"));
if (files.length === 0) {
  console.log(`Nothing to do: there is nothing new in ${FOLDER}/.`);
} else if (release === undefined) {
  console.error("Which release is it? For example: bun run changes 2026.12.2");
  process.exitCode = 1;
} else {
  const lines = files
    .map((path) => ({ path, at: cameAt(path), says: readFileSync(path, "utf8").trim() }))
    .sort((a, b) => b.at - a.at || a.path.localeCompare(b.path))
    .map(({ says }) => says);
  writeFileSync(LOG, withLines(readFileSync(LOG, "utf8"), release, lines.join("\n")));
  files.forEach((path) => rmSync(path));
  console.log(`${files.length} from ${FOLDER}/ stand under ${release} in ${LOG} now.`);
}
