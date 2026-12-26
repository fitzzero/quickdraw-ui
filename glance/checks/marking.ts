// The marking from end to end, with two readers that ask nobody.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Collected, Read, Rewritten } from "../collect";
import { Runner } from "../runner";
import { writeResults } from "../score";
import { limitsOf } from "../verdict";
import { inFolder, knows, options, silent } from "./home";
import type { Found } from "./shared";

/** Answers that got another mark than 100% or 0%. */
const badReads = (reads: readonly Read[]): string[] =>
  reads
    .filter(({ reader, right }) => right !== (reader === knows.name ? 1 : 0))
    .map(
      ({ reader, form, drawing, question, right }) =>
        `${reader} gets ${right} for "${question.text}" (${form}, ${drawing})`,
    );

function isRight({ reader, task, done, kept }: Rewritten): boolean {
  if (reader === knows.name) {
    return done.same === done.of && kept.same === kept.of;
  }
  // A small change that nobody sends leaves the drawing as it was, and that's right so.
  return done.same === 0 && (task.endsWith("small") || kept.same === 0);
}

const badChanges = ({ changes, rows }: Collected): string[] =>
  [...changes, ...rows]
    .filter((one) => !isRight(one))
    .map(({ reader, task, form, drawing, done, kept }) => {
      const [made, left] = [`${done.same} of ${done.of} done`, `${kept.same} of ${kept.of} left`];
      return `${reader}: ${made}, ${left} in ${task} ${form} ${drawing}`;
    });

/** What the four limits say when only this reader counts. */
function limits(full: Collected, name: string): string {
  const own = <T extends { reader: string }>(list: readonly T[]): T[] =>
    list.filter(({ reader }) => reader === name);
  return limitsOf({ ...full, reads: own(full.reads), rows: own(full.rows) })
    .map(({ name: limit, passed }) => (passed ? limit : `not ${limit}`))
    .join(", ");
}

function badLimits(full: Collected): string[] {
  const [good, bad] = [limits(full, knows.name), limits(full, silent.name)];
  return [
    ...(good === "A, B, C, D" ? [] : [`the reader that knows everything passes ${good}`]),
    // B only compares, and nobody is behind when both have nothing.
    ...(bad === "not A, B, not C, not D" ? [] : [`the reader that says nothing passes ${bad}`]),
  ];
}

/** One reader knows every answer and gets 100%, the other one says nothing and gets 0%. */
export function madeUp(): Promise<Found> {
  return inFolder(async (home) => {
    const wrong: string[] = [];
    for (const round of ["1", "mixed", "2"] as const) {
      const { open } = await new Runner(options(home, round, [knows, silent])).run();
      wrong.push(...(open === 0 ? [] : [`round ${round} leaves ${open} calls open`]));
    }
    const rounds = writeResults(home);
    let calls = 0;
    for (const [round, collected] of rounds) {
      const { reads, changes, rows, counts } = collected;
      calls += counts.reduce((sum, { answered }) => sum + answered, 0);
      const [some, more] = [
        reads.length > 0,
        changes.length > 0 && (round === "1" || rows.length > 0),
      ];
      wrong.push(...(some && (more || round === "mixed") ? [] : [`round ${round} lacks answers`]));
      wrong.push(...badReads(reads), ...badChanges(collected));
      wrong.push(...(round === "2" ? badLimits(collected) : []));
    }
    const page = readFileSync(join(home, "RESULTS.md"), "utf8");
    const shows = /100\.0%.*\| 0\.0%/.test(page);
    return {
      said: `${calls} calls to two made-up readers: 100% and 0%, up to RESULTS.md`,
      wrong: [...wrong, ...(shows ? [] : ["RESULTS.md doesn't show 100% and 0%"])],
    };
  });
}
