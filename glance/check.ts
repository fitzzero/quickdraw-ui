// Checks the whole test without asking a model: bun glance/check.ts
import { everyChange, together } from "./checks/changes";
import { compiled, typedMistakes } from "./checks/compiler";
import { sizes, thereAndBack } from "./checks/drawings";
import { examples, forgotten, messy, savedPapers, spoiled } from "./checks/examples";
import { madeUp } from "./checks/marking";
import { mistakes, pages } from "./checks/pages";
import { privateNames, prompts } from "./checks/private";
import { enough, keys, nothingOnTop, ownWords, solved } from "./checks/questions";
import { averaged, rules } from "./checks/rules";
import { nothingPrivate, onlySome, staysOpen, stopAndGo, thrownAway } from "./checks/runner";

const CHECKS = [
  ...[sizes, thereAndBack, everyChange, together],
  ...[pages, mistakes, compiled, typedMistakes],
  ...[
    keys,
    solved,
    enough,
    nothingOnTop,
    ownWords,
    examples,
    messy,
    spoiled,
    forgotten,
    savedPapers,
  ],
  ...[privateNames, prompts],
  ...[madeUp, averaged, rules, stopAndGo, onlySome, thrownAway, nothingPrivate, staysOpen],
];

type Found = Awaited<ReturnType<(typeof CHECKS)[number]>>;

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
