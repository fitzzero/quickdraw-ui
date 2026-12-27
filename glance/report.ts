// The page with the tables that `score.ts` writes.
import { ASKS } from "./ask";
import { type Round, ROUNDS, type Task } from "./calls";
import type { Collected, Read, Rewritten } from "./collect";
import type { FormName } from "./forms";
import { READERS } from "./readers";
import {
  behind,
  type Limit,
  limitsOf,
  proofOf,
  readersOf,
  share,
  shareOf,
  typedOf,
  winnerOf,
} from "./verdict";

const percent = (value: number | undefined): string =>
  value === undefined ? "" : `${value.toFixed(1)}%`;

function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join("\n");
}

const readersIn = (list: readonly { reader: string }[]): string[] =>
  READERS.map(({ name }) => name).filter((name) => list.some(({ reader }) => reader === name));

const FORM_NAMES: Readonly<Record<FormName, string>> = {
  today: "Today's",
  marks: "Marks",
  blocks: "Blocks",
  ours: "The winner",
  typed: "Typed code",
  html: "HTML",
  json: "JSON",
  picture: "A picture",
};
const TASK_NAMES: Partial<Record<Task, string>> = {
  "read-page": "with its page",
  "change-small": "as small changes",
  "ten-small": "as small changes",
  ten: "whole",
};

/** Groups by form and task, in the order they come. */
function groups<T extends { form: FormName; task: Task }>(list: readonly T[]): Map<string, T[]> {
  const found = new Map<string, T[]>();
  for (const one of list) {
    const task = TASK_NAMES[one.task];
    const name =
      one.task === "guess" ? "No drawing at all" : FORM_NAMES[one.form] + (task ? `, ${task}` : "");
    found.set(name, [...(found.get(name) ?? []), one]);
  }
  return found;
}

/** How many answers each reader got right with each form. */
function readTable(reads: readonly Read[]): string {
  const readers = readersIn(reads);
  const rows = [...groups(reads)].map(([name, own]) => {
    const each = readersOf(own);
    // Not everybody has answered every call, so the most that one of them got.
    const counts = readers.map((reader) => own.filter((one) => one.reader === reader).length);
    return [
      name,
      ...readers.map((reader) => percent(each.get(reader))),
      `**${percent(share(own))}**`,
      String(Math.max(...counts)),
    ];
  });
  return table(["Right answers", ...readers, "All readers", "Questions"], rows);
}

/** How many changes each reader made as asked, and how much of the rest it kept. */
function changeTable(title: string, list: readonly Rewritten[]): string {
  const readers = readersIn(list);
  const rows = [...groups(list)].flatMap(([name, own]) =>
    (["done", "kept"] as const).map((what) => [
      `${name}: ${what === "done" ? "done as asked" : "the rest is the same"}`,
      ...readers.map((reader) =>
        percent(
          shareOf(
            own.filter((one) => one.reader === reader),
            what,
          ),
        ),
      ),
      `**${percent(shareOf(own, what))}**`,
    ]),
  );
  return table([title, ...readers, "All readers"], rows);
}

/** How well each kind of question goes in each form. */
function kindTable(reads: readonly Read[]): string {
  const forms = [...groups(reads)];
  const rows = ASKS.map((ask) => [
    ask,
    ...forms.map(([, own]) => {
      const kind = own.filter(({ question }) => question.ask === ask);
      return kind.length === 0 ? "can't say" : percent(share(kind));
    }),
  ]);
  return table(["Kind", ...forms.map(([name]) => name)], rows);
}

function firstRound(first: Collected): string[] {
  const { base, why, decisions, today, mixed } = winnerOf(first);
  const rows = decisions.map(({ letter, what, asks, marks, blocks, of, winner, why: reason }) => [
    `${letter}: ${what}`,
    asks.join(", "),
    `${marks.toFixed(1)} of ${of}`,
    `${blocks.toFixed(1)} of ${of}`,
    `**${FORM_NAMES[winner]}**`,
    reason,
  ]);
  const better = today.map(({ ask, ahead }) => `${ask} by ${ahead.toFixed(1)}`).join(", ");
  return [
    "## The first round: which words win",
    readTable(first.reads),
    `**The base is ${FORM_NAMES[base]}:** ${why}.`,
    table(["Choice", "Judged by", "Marks", "Blocks", "Wins", "Because"], rows),
    `Every reader counts the same: when it reads three times, two right answers are two thirds of one. Words from the other wording only come in with at least 5 more right answers. ${
      better === "" ? "Today's form wins no kind." : `Today's form wins ${better}.`
    } ${mixed ? "The winner takes words from both, so it has to read these drawings once more." : "The winner is unmixed."}`,
    changeTable("Three changes in one call", first.changes),
    ...typedCode(first, base),
    kindTable(first.reads),
  ];
}

function limitLines(limits: readonly Limit[], readers: readonly string[]): string {
  const names = (passed: boolean | undefined): string =>
    limits
      .filter((limit) => limit.passed === passed)
      .map(({ name }) => name)
      .join(", ");
  const parts = [
    ...(names(true) === "" ? [] : [`Passed: ${names(true)}.`]),
    ...(names(false) === "" ? [] : [`Missed: ${names(false)}.`]),
    ...(names(undefined) === "" ? [] : [`Not decided yet: ${names(undefined)}.`]),
  ];
  return (
    `**${parts.join(" ")}** Nothing is waived: what a reader only understands with help counts ` +
    `as not passed. Read by ${readers.join(", ")}.`
  );
}

function fullRound(full: Collected, limits: readonly Limit[]): string[] {
  const word = (passed: boolean | undefined): string =>
    passed === undefined ? "not decided yet" : passed ? "passed" : "**missed**";
  return [
    "## The full round: is it good enough",
    table(
      ["Limit", "What it asks", "What came out", ""],
      limits.map(({ name, asks, found, passed }) => [name, asks, found, word(passed)]),
    ),
    readTable(full.reads),
    kindTable(full.reads),
    changeTable("Three changes in one call", full.changes),
    ...(full.rows.length > 0 ? [changeTable("Ten changes and back, one a call", full.rows)] : []),
    ...typedCode(full, "ours"),
  ];
}

/** Whether something speaks against typed code as what a drawing is kept as. */
function typedCode(collected: Collected, text: FormName): string[] {
  const found = typedOf(collected, text);
  if (!found) {
    return [];
  }
  const { right, kept, tooFar } = found;
  const kinds = tooFar ? behind(collected, text) : [];
  const name = text === "ours" ? "the winner" : FORM_NAMES[text];
  return [
    `**${tooFar ? "Something" : "Nothing"} speaks against typed code as the file of a drawing.** ` +
      `It has ${percent(right.code)} right answers, and ${name} ${percent(right.text)}. After ` +
      `three changes ${percent(kept.code)} of the rest is the same, and in ${name} ` +
      `${percent(kept.text)}. More than 5 points behind in one of the two would be a reason to ` +
      `think again.${kinds.length === 0 ? "" : ` In reading it's behind in ${kinds.join(", ")}.`}`,
  ];
}

const ROUND_NAMES: Readonly<Record<Round, string>> = {
  "1": "first",
  mixed: "proof of a mixed winner",
  "2": "full",
};

function countTable(rounds: ReadonlyMap<Round, Collected>): string {
  const rows = [...rounds].flatMap(([round, { counts }]) =>
    counts.map(({ reader, answered, total, input, output }) => [
      ROUND_NAMES[round],
      reader,
      `${answered} of ${total}`,
      input.toLocaleString("en"),
      output.toLocaleString("en"),
    ]),
  );
  return table(["Round", "Reader", "Calls answered", "Tokens in", "Tokens out"], rows);
}

/** The calls that nobody answered: how many of which kind each reader has. */
function openCalls(rounds: ReadonlyMap<Round, Collected>): string {
  const each = [...rounds].flatMap(([round, { counts }]) =>
    counts.flatMap(({ reader, open }) => {
      const kinds = new Map<string, number>();
      for (const { task, form } of open) {
        const kind = task === "guess" ? "`guess`" : `\`${task} ${form}\``;
        kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
      }
      const list = [...kinds].map(([kind, count]) => `${count} of ${kind}`).join(" and ");
      return kinds.size === 0 ? [] : [`${reader} ${list} in the ${ROUND_NAMES[round]} round`];
    }),
  );
  const all = "Without the calls that failed. An open call never counts as wrong.";
  return each.length === 0 ? all : `${all} These are open: ${each.join(", ")}.`;
}

/** What somebody wrote by hand: what a builder has to know, notes about a round, and what was asked after both. */
export interface Written {
  readonly summary: string | undefined;
  readonly later: string | undefined;
  readonly notesOf: (round: Round) => string | undefined;
}

/** The whole page, from the marked answers of every round and what somebody wrote about them. */
export function report(
  rounds: ReadonlyMap<Round, Collected>,
  { summary, later, notesOf }: Written,
): string {
  const [first, mixed, full] = ROUNDS.map((round) => rounds.get(round)) as [
    Collected,
    Collected,
    Collected,
  ];
  const limits = limitsOf(full);
  const hasFull = full.reads.length > 0;
  const noted = (round: Round): string[] => {
    const notes = notesOf(round);
    return notes === undefined ? [] : ["### Notes", notes];
  };
  const proof = proofOf(first, mixed, winnerOf(first).base);
  const parts = [
    "# What came out",
    hasFull
      ? limitLines(limits, readersIn(full.reads))
      : "**The full round hasn't been asked yet, so no limit is decided.**",
    "`bun glance/score.ts` writes this page from the saved answers.",
    ...(hasFull && summary !== undefined ? ["## What a builder has to know", summary] : []),
    ...(first.reads.length > 0 ? [...firstRound(first), ...noted("1")] : []),
    ...(proof
      ? [
          "## The proof of a mixed winner",
          `On the first round's questions it has ${percent(proof.ours)} right answers, and its ` +
            `base ${percent(proof.base)}. ${
              proof.ours < proof.base
                ? "It's behind, so the base wins unmixed."
                : "It isn't behind, so it stays."
            }`,
        ]
      : []),
    ...(hasFull ? [...fullRound(full, limits), ...noted("2")] : []),
    ...(later === undefined ? [] : ["## Words that came later", later]),
    "## What it took",
    openCalls(rounds),
    countTable(rounds),
  ];
  return `${parts.join("\n\n")}\n`;
}
