// Marks the saved answers and writes the tables: bun glance/score.ts
//   --wrong 20   prints that many answers that were marked wrong. Read them before you
//                believe a table: a question or the marking may be at fault.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Round, ROUNDS } from "./calls";
import { collect, type Collected } from "./collect";
import { inWords } from "./judge";
import { random, shuffle } from "./pick";
import { report } from "./report";
import { format } from "./store";

/** Marks everything and writes the page. */
export function writeResults(home: string): Map<Round, Collected> {
  const rounds = new Map(ROUNDS.map((round) => [round, collect(home, round)]));
  const path = join(home, "RESULTS.md");
  writeFileSync(path, report(rounds));
  format(path);
  return rounds;
}

/** Prints some answers that were marked wrong. */
function printWrong(rounds: ReadonlyMap<Round, Collected>, count: number): void {
  const wrong = [...rounds.values()].flatMap(({ reads }) =>
    reads
      .filter(({ task }) => task !== "guess")
      .flatMap((read) => read.wrong.map((answer) => ({ read, answer }))),
  );
  for (const { read, answer } of shuffle(wrong, random(1)).slice(0, count)) {
    const { reader, form, drawing, question } = read;
    console.log(`${reader}, ${form}, ${drawing}, ${question.ask}\n  ${question.text}`);
    console.log(`  key:    ${inWords(question)}\n  answer: ${answer}\n`);
  }
  console.log(`${wrong.length} answers were marked wrong.`);
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { home: { type: "string", default: import.meta.dirname }, wrong: { type: "string" } },
  });
  const rounds = writeResults(values.home);
  if (values.wrong !== undefined) {
    printWrong(rounds, Number(values.wrong));
  }
}
