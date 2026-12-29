// Asks npm whether it has the version in package.json, for .github/workflows/publish.yml: only a new one goes out. Until
// somebody has published the package for the first time, by hand, nothing does. See docs/releasing.md.
import { appendFileSync, readFileSync } from "node:fs";

/** A test has one of its own. */
const REGISTRY = process.argv[2] ?? "https://registry.npmjs.org";

const { name, version } = JSON.parse(readFileSync("package.json", "utf8")) as {
  name: string;
  version: string;
};
const answer = await fetch(`${REGISTRY}/${name.replace("/", "%2f")}`);
if (!answer.ok && answer.status !== 404) {
  throw new Error(`npm can't say whether it has ${name} ${version}: ${answer.status}`);
}
const known = answer.ok
  ? ((await answer.json()) as { versions: Record<string, unknown> }).versions
  : undefined;
const isNew = known !== undefined && !(version in known);

function answerInWords(): string {
  if (known === undefined) {
    return `${name} isn't on npm yet, so nothing goes out. The first time is by hand: see docs/releasing.md.`;
  }
  return isNew
    ? `npm doesn't have ${name} ${version} yet, so it goes out now.`
    : `npm has ${name} ${version} already, so nothing goes out.`;
}
const says = answerInWords();
console.log(says);
const { GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary } = process.env;
if (output) {
  appendFileSync(output, `version=${version}\nis-new=${isNew}\n`);
}
if (summary) {
  appendFileSync(summary, `${says}\n`);
}
