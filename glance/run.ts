// Asks the readers: bun glance/run.ts --round 1 --family claude
//
// It starts no new call after 45 seconds and ends within a minute. The next start goes on
// where this one stopped, so start it again until it says that nothing is open.
//   --only    asks only the calls whose name fits, such as "read typed 03-one-chat 1". Read the
//             wrong answers of a few before you ask the rest: --only "^read .* 1$"
//   --dry     prints the calls and about how many tokens they take, and asks nobody
//   --again   asks the calls once more that failed four times
//   --clean   deletes the sessions that a program kept for this round, and no others
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { knowsAll, rightAnswer, textFor } from "./answers";
import { type Call, callsOf, drawingsOf, makePapers, nameOf, type Round, ROUNDS } from "./calls";
import type { FormName } from "./forms";
import { promptOf } from "./prompts";
import { AT_ONCE, type Reader, READERS } from "./readers";
import { NORMAL, Runner } from "./runner";
import { Store } from "./store";

/** How many characters make one of Claude's tokens, counted once with real prompts. */
const CHARACTERS: Partial<Record<FormName, number>> = { json: 2, html: 2.5 };
const tokens = (text: string, form: FormName): number => text.length / (CHARACTERS[form] ?? 2.7);
/** What a model thinks before it answers. A guess. */
const THINKING = 350;
/** What a picture of the largest size takes. */
const PICTURE = 2600;

const thousands = (count: number): string => `${Math.round(count / 1000)}k`;

/** Prints what a round would ask, and asks nobody. */
function dry(store: Store, round: Round, readers: readonly Reader[], only: RegExp): void {
  const papers = store.papers() ?? makePapers(round);
  const drawings = drawingsOf(round);
  const all = readers.map((reader) => {
    const calls = callsOf(round, papers, reader).filter((call) =>
      only.test(nameOf({ ...call, step: 1 })),
    );
    let [into, out] = [0, 0];
    const tasks = new Map<string, number>();
    for (const call of calls) {
      const [drawing, paper] = [drawings.get(call.drawing), papers.get(call.drawing)];
      if (!drawing || !paper) {
        continue;
      }
      const right = (one: Call): string => rightAnswer(one, drawing, paper);
      const text = textFor(call, drawing, (step) => right({ ...call, step })) ?? "";
      const shown = call.form === "picture" ? PICTURE : 0;
      into += tokens(promptOf(call, paper, text), call.form) + shown + reader.own;
      out += tokens(right(call), call.form) + THINKING;
      const task = `${call.task} ${call.form}`;
      tasks.set(task, (tasks.get(task) ?? 0) + 1);
    }
    const list = [...tasks].map(([task, count]) => `${count} ${task}`).join(", ");
    console.log(
      `${reader.name}: ${calls.length} calls, ${thousands(into)} in, ${thousands(out)} out`,
    );
    console.log(`  ${list}`);
    return { calls: calls.length, tokens: into + out };
  });
  const sum = (key: "calls" | "tokens"): number =>
    all.reduce((before, one) => before + one[key], 0);
  console.log(
    `Round ${round}: ${sum("calls")} calls, about ${(sum("tokens") / 1e6).toFixed(2)} million tokens`,
  );
}

/** Deletes the sessions that this runner has started. */
function clean(store: Store): void {
  const ids = store.sessions();
  if (ids.length === 0) {
    console.log("There are no sessions to delete.");
    return;
  }
  const made = spawnSync("agy", ["conversations", "clean", "--yes", ...ids], { encoding: "utf8" });
  if (made.status !== 0) {
    throw new Error(`agy didn't delete them: ${made.error?.message ?? made.stderr}`);
  }
  store.forgetSessions();
  console.log(`${ids.length} sessions deleted.`);
}

async function ask(
  store: Store,
  round: Round,
  family: Reader["family"],
  only: RegExp,
): Promise<void> {
  const readers = READERS.filter((reader) => reader.family === family);
  const unlock = store.lock(family);
  try {
    const say = (text: string): void => {
      console.log(text);
    };
    const { home } = store;
    const runner = new Runner({
      ...{ home, round, readers, only, atOnce: AT_ONCE[family], say },
      ...NORMAL,
    });
    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      process.once(signal, () => {
        runner.stop();
      });
    }
    const { open, stuck } = await runner.run();
    if (open > 0) {
      console.log(`${open} calls are open. Start it again.`);
    } else if (stuck > 0) {
      console.log(`Done, but ${stuck} calls stay open: they failed four times. --again asks them.`);
    } else {
      console.log("Nothing is open.");
    }
  } finally {
    unlock();
  }
}

/** The questions that were saved when the round began count. But somebody has to know their keys. */
function checkPapers(store: Store, round: Round): void {
  const [saved, drawings] = [store.papers(), drawingsOf(round)];
  const strange = [...(saved ?? [])].filter(([name, paper]) => {
    const drawing = drawings.get(name);
    return !drawing || !knowsAll(paper, drawing);
  });
  if (strange.length > 0) {
    throw new Error(
      `results/${round}/asked.json has questions that the code doesn't know any more. Take the one ` +
        "from the repository, or delete it when nobody has asked them yet.",
    );
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      round: { type: "string" },
      family: { type: "string" },
      home: { type: "string", default: import.meta.dirname },
      only: { type: "string", default: "" },
      dry: { type: "boolean", default: false },
      again: { type: "boolean", default: false },
      clean: { type: "boolean", default: false },
    },
  });
  const round = ROUNDS.find((one) => one === values.round);
  const family = READERS.find((reader) => reader.family === values.family)?.family;
  if (!round || !family) {
    throw new Error(`say --round ${ROUNDS.join(" or ")} and --family claude or gemini`);
  }
  const { home } = values;
  const only = new RegExp(values.only);
  const store = new Store(home, round);
  const readers = READERS.filter((reader) => reader.family === family);
  if (values.dry) {
    dry(store, round, readers, only);
  } else if (values.clean) {
    clean(store);
  } else {
    if (family === "made-up" && home === import.meta.dirname) {
      throw new Error("the made-up readers need a folder of their own, with --home");
    }
    if (values.again) {
      for (const { name } of readers) {
        store.saveTries(name, new Map());
      }
    }
    checkPapers(store, round);
    await ask(store, round, family, only);
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
