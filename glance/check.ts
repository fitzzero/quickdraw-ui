// Checks the whole test without asking a model: bun glance/check.ts
import { everyChange, together } from "./checks/changes";
import { sizes, thereAndBack } from "./checks/drawings";
import { examples } from "./checks/examples";
import { madeUp } from "./checks/marking";
import { mistakes, pages } from "./checks/pages";
import { privateNames, prompts } from "./checks/private";
import { enough, keys, nothingOnTop, ownWords } from "./checks/questions";
import { staysOpen, stopAndGo, thrownAway } from "./checks/runner";
import type { Found } from "./checks/shared";

const CHECKS: readonly (() => Found | Promise<Found>)[] = [
  ...[sizes, thereAndBack, everyChange, together],
  ...[pages, mistakes],
  ...[keys, enough, nothingOnTop, ownWords, examples],
  ...[privateNames, prompts],
  ...[madeUp, stopAndGo, thrownAway, staysOpen],
];

/** How many mistakes of one check get printed. */
const SHOWN = 12;

let failed = 0;
for (const check of CHECKS) {
  let found: Found;
  try {
    found = await check();
  } catch (error) {
    found = { said: check.name, wrong: [error instanceof Error ? error.message : String(error)] };
  }
  const { said, wrong } = found;
  console.log(`${wrong.length === 0 ? "ok   " : "WRONG"}  ${said}`);
  for (const what of wrong.slice(0, SHOWN)) {
    console.log(`         ${what}`);
  }
  if (wrong.length > SHOWN) {
    console.log(`         and ${wrong.length - SHOWN} more`);
  }
  failed += wrong.length === 0 ? 0 : 1;
}
console.log(failed === 0 ? "Everything holds." : `${failed} of ${CHECKS.length} checks fail.`);
process.exitCode = failed === 0 ? 0 : 1;
