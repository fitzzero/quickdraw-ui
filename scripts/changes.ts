// Puts the files in changes/ into CHANGELOG.md, under a heading for the release, the newest first, and takes them
// away. The release also gets its number there, in package.json for npm, and in the source. Whoever cuts a release runs it,
// on the release's branch or with its name: bun run changes 2026.12.2
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const LOG = "CHANGELOG.md";
const PACKAGE = "package.json";
const FOLDER = "changes";
/** Where the number stands: for npm, and in the HTML of each page that a build writes. */
const NUMBERS = {
  [PACKAGE]: /(?<="version": ").*?(?=")/,
  "src/twin/made.ts": /(?<=VERSION = ").*?(?=")/,
};
/** The headings of all releases. Those from before the first number have none. */
const RELEASES = /^## \[(.+?)\](?:, version (\S+))?\n\n/gm;
/** With the name of a release as its version, 2026.12.3, package.json says that all have the same one everywhere. */
const NAME = /^2\d{3}\./;
/** How a line begins that asks something of an app: changes/README.md says when. */
const ASKS = /^- \*\*To change\b/m;

const git = (...args: readonly string[]): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
/** When a file has come into this branch. One that isn't in there yet is the newest. */
const cameAt = (path: string): number =>
  Number(git("log", "-1", "--diff-filter=A", "--format=%ct", "--", path) || Number.MAX_VALUE);
const releaseOf = (branch: string): string | undefined => /^release\/(.+)$/.exec(branch)?.[1];

/** `^0.3.0` takes 0.3.1 and never 0.4.0. From 1.0.0 on, it's the first number that an app stays with. */
function after(version: string, asks: boolean): string {
  const [major = 0, minor = 0, fix = 0] = version.split(".").map(Number);
  if (!asks) {
    return [major, minor, fix + 1].join(".");
  }
  return major === 0 ? `0.${minor + 1}.0` : `${major + 1}.0.0`;
}
/**
 * The number of a release: the one after the last release. When package.json has a higher one, that stays. Then somebody
 * has written it there, or this release has its number already, and only gets a few more lines.
 */
function numberOf(release: string, log: string, asks: boolean): string {
  const { version } = JSON.parse(readFileSync(PACKAGE, "utf8")) as { version: string };
  if (NAME.test(version)) {
    return release;
  }
  const others = [...log.matchAll(RELEASES)].filter(([, name]) => name !== release);
  const last = others.find(([, , number]) => number !== undefined)?.[2];
  const next = last === undefined ? version : after(last, asks);
  return next.localeCompare(version, "en", { numeric: true }) > 0 ? next : version;
}
/** The log with new lines under the heading of this release, in front of all that stands there. */
function withLines(log: string, release: string, number: string, lines: string): string {
  const heading = `## [${release}], version ${number}\n\n`;
  const known = [...log.matchAll(RELEASES)].find(([, name]) => name === release);
  if (known) {
    const rest = log.slice(known.index + known[0].length);
    return `${log.slice(0, known.index)}${heading}${lines}\n${rest}`;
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
    .map(({ says }) => says)
    .join("\n");
  const log = readFileSync(LOG, "utf8");
  const number = numberOf(release, log, ASKS.test(lines));
  writeFileSync(LOG, withLines(log, release, number, lines));
  for (const [path, before] of Object.entries(NUMBERS)) {
    writeFileSync(path, readFileSync(path, "utf8").replace(before, number));
  }
  files.forEach((path) => rmSync(path));
  console.log(`${files.length} from ${FOLDER}/ stand under ${release} in ${LOG} now.`);
  console.log(`Its version is ${number}, also in ${Object.keys(NUMBERS).join(" and ")}.`);
}
