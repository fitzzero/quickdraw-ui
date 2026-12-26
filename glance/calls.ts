// Which calls a round has, and what it asks about each drawing.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Question, questions } from "./ask";
import { changes } from "./change";
import { isFlat } from "./form";
import { formOf, type FormName } from "./forms";
import { pickEven, pickForWords, pickTen, pickThree } from "./pick";
import { type Drawing, spots } from "./tree";

export const TASKS = [
  /** Questions about a drawing. */
  "read",
  /** The same, with the page that explains the form. */
  "read-page",
  /** The same, without the drawing: to see what can be guessed. */
  "guess",
  /** Three changes, and the whole text back. */
  "change",
  /** Three changes, and only small changes back. */
  "change-small",
  /** Ten changes and their opposites, one a call, each with the text the last one left. */
  "ten",
  "ten-small",
] as const;
export type Task = (typeof TASKS)[number];

/** 1 finds the words, `mixed` tests a winner that takes words from both, 2 holds it to the limits. */
export const ROUNDS = ["1", "mixed", "2"] as const;
export type Round = (typeof ROUNDS)[number];

export type Size = "small" | "large";
export type Family = "claude" | "gemini" | "made-up";

export interface Call {
  readonly task: Task;
  readonly form: FormName;
  readonly drawing: string;
  readonly run: number;
  /** Where it stands in a row of calls. 1 when it stands alone. */
  readonly step: number;
}

export const nameOf = ({ task, form, drawing, run, step }: Call): string =>
  [task, form, drawing, run, ...(isRow(task) ? [step] : [])].join(" ");

/** Whether a call needs the answer to the one before it. */
export const isRow = (task: Task): boolean => task === "ten" || task === "ten-small";

interface Job {
  readonly task: Task;
  readonly forms: readonly FormName[];
  /** How often each reader does it. */
  readonly runs: Readonly<Record<Size, number>>;
  readonly drawings?: readonly string[];
}

/** The first round reads the pages and back ends that are neither the smallest nor the largest. */
const FIRST = ["03", "04", "05", "08", "09", "11"];
const ONCE = { small: 1, large: 1 };
const THRICE = { small: 3, large: 3 };

const JOBS: Readonly<Record<Round, readonly Job[]>> = {
  "1": [
    { task: "change", forms: ["today", "marks", "blocks", "typed"], runs: ONCE },
    { task: "read", forms: ["today", "marks", "blocks", "typed"], runs: { small: 3, large: 1 } },
  ],
  mixed: [{ task: "read", forms: ["ours"], runs: { small: 3, large: 1 } }],
  "2": [
    { task: "ten", forms: ["ours"], runs: ONCE, drawings: ["03", "09"] },
    { task: "ten-small", forms: ["ours"], runs: ONCE, drawings: ["03", "09"] },
    { task: "change", forms: ["ours", "typed", "html"], runs: ONCE },
    { task: "change-small", forms: ["ours"], runs: ONCE },
    { task: "read", forms: ["ours", "typed", "html"], runs: THRICE },
    { task: "read", forms: ["json", "picture"], runs: ONCE },
    { task: "read-page", forms: ["ours"], runs: ONCE },
    { task: "guess", forms: ["ours"], runs: ONCE },
  ],
};

const FOLDER = join(import.meta.dirname, "drawings");

/** The drawings by the names of their files, in order. */
export function load(only?: readonly string[]): Map<string, Drawing> {
  const files = readdirSync(FOLDER)
    .filter((file) => file.endsWith(".json"))
    .sort();
  return new Map(
    files
      .filter((file) => !only || only.some((number) => file.startsWith(number)))
      .map((file) => [
        file.replace(/\.json$/, ""),
        JSON.parse(readFileSync(join(FOLDER, file), "utf8")) as Drawing,
      ]),
  );
}

export const drawingsOf = (round: Round): Map<string, Drawing> =>
  load(round === "2" ? undefined : FIRST);

/** A question or a change as it was asked, and the forms that can't say it. */
export interface Item {
  readonly text: string;
  readonly not?: readonly FormName[];
}

/**
 * What a round asks about a drawing. It's saved when the round starts, so that every reader
 * gets the same, and a question that turns out wrong can be taken out of the marking without
 * moving the others.
 */
export interface Paper {
  readonly questions: readonly Item[];
  readonly changes: readonly Item[];
  /** Ten changes, each followed by its opposite. */
  readonly tens?: readonly Item[];
}

const SEED = 7;

/** Which questions each drawing gets. The full round asks fewer about the two smallest. */
function pickFor(round: Round, drawings: ReadonlyMap<string, Drawing>): Map<string, Question[]> {
  const all = new Map([...drawings].map(([name, drawing]) => [name, questions(drawing)]));
  if (round === "2") {
    const isSmall = (drawing: Drawing | undefined): boolean =>
      drawing !== undefined && spots(drawing).length < 10;
    return pickEven(all, (name) => (isSmall(drawings.get(name)) ? 5 : 12), SEED);
  }
  return new Map([...all].map(([name, list]) => [name, pickForWords(list, 20, SEED)]));
}

/** Makes the paper of a round. */
export function makePapers(round: Round): Map<string, Paper> {
  const drawings = drawingsOf(round);
  const forms = [...new Set(JOBS[round].flatMap((job) => job.forms))];
  const item = (text: string, can: (form: FormName) => boolean): Item => {
    const not = forms.filter((form) => !can(form));
    return not.length > 0 ? { text, not } : { text };
  };
  const all = new Map([...drawings].map(([name, drawing]) => [name, changes(drawing)]));
  const three = pickThree(all, SEED);
  const asked = pickFor(round, drawings);
  const rows = JOBS[round].filter(({ task }) => isRow(task)).flatMap((job) => job.drawings ?? []);
  return new Map(
    [...drawings].map(([name, drawing]) => {
      const ten = rows.some((number) => name.startsWith(number))
        ? pickTen(all.get(name) ?? [], SEED)
        : [];
      return [
        name,
        {
          questions: (asked.get(name) ?? []).map((one) =>
            item(one.text, (form) => formOf(form).asks(one, drawing)),
          ),
          changes: (three.get(name) ?? []).map((one) =>
            item(one.there.say, (form) => formOf(form).makes(one, drawing)),
          ),
          ...(ten.length > 0
            ? { tens: ten.flatMap(({ there, back }) => [{ text: there.say }, { text: back.say }]) }
            : {}),
        },
      ];
    }),
  );
}

/** What a form gets to answer. What it can't say is never asked and never wrong. */
export const itemsFor = (items: readonly Item[], form: FormName): Item[] =>
  items.filter(({ not }) => !not?.includes(form));

/** Every call of a round for one reader. */
export function callsOf(
  round: Round,
  papers: ReadonlyMap<string, Paper>,
  reader: { size: Size; sees: boolean },
): Call[] {
  const drawings = drawingsOf(round);
  return JOBS[round].flatMap(({ task, forms, runs, drawings: only }) =>
    forms.flatMap((form) =>
      [...papers].flatMap(([name, paper]) => {
        const drawing = drawings.get(name);
        const items = task.startsWith("change") ? paper.changes : paper.questions;
        const steps = isRow(task) ? (paper.tens?.length ?? 0) : 1;
        const wanted = !only || only.some((number) => name.startsWith(number));
        const possible = form !== "picture" || (reader.sees && drawing && isFlat(drawing));
        if (!wanted || !possible || itemsFor(items, form).length === 0) {
          return [];
        }
        return Array.from({ length: runs[reader.size] }, (_, run) =>
          Array.from({ length: steps }, (__, step) => ({
            task,
            form,
            drawing: name,
            run: run + 1,
            step: step + 1,
          })),
        ).flat();
      }),
    ),
  );
}
