// The rules for the winner and the four limits, with tallies right at their edges.
import { type Ask, type Question, questions } from "../ask";
import { type Call, type Family, itemsFor, load, makePapers, type Task } from "../calls";
import type { Collected, Read, Rewritten } from "../collect";
import type { FormName } from "../forms";
import { Runner } from "../runner";
import { writeResults } from "../score";
import { limitsOf, proofOf, typedOf, winnerOf } from "../verdict";
import { inFolder, knows, options } from "./home";
import type { Found } from "./shared";

const READER: Readonly<Record<string, Family>> = {
  "claude-small": "claude",
  "claude-large": "claude",
  "gemini-small": "gemini",
  "gemini-large": "gemini",
};
const NAMES = Object.keys(READER);

interface Asked {
  readonly drawing: string;
  readonly question: Question;
  /** Which one of its kind it is. */
  readonly nth: number;
}

/** Up to ten questions of each kind, the same for every reader and form. */
function tenOfEach(): Asked[] {
  const counts = new Map<Ask, number>();
  return [...load()].flatMap(([drawing, tree]) =>
    questions(tree).flatMap((question) => {
      const nth = counts.get(question.ask) ?? 0;
      counts.set(question.ask, nth + 1);
      return nth < 10 ? [{ drawing, question, nth }] : [];
    }),
  );
}

/** How right a reader is with the nth question of a kind. */
type Right = (one: { reader: string; form: FormName; ask: Ask; nth: number }) => number;

function reads(forms: readonly FormName[], right: Right): Read[] {
  const asked = tenOfEach();
  return NAMES.flatMap((reader) =>
    forms.flatMap((form) =>
      asked.map(({ drawing, question, nth }) => ({
        ...{ reader, family: READER[reader] ?? "claude", task: "read" as const, form, drawing },
        ...{ question, right: right({ reader, form, ask: question.ask, nth }), wrong: [] },
      })),
    ),
  );
}

const changed = (
  task: Task,
  form: FormName,
  [done, kept]: readonly [number, number],
): Rewritten[] =>
  NAMES.map((reader) => ({
    ...{ reader, family: READER[reader] ?? "claude", task, form, drawing: "03-one-chat" },
    ...{ done: { same: done, of: 20 }, kept: { same: kept, of: 1000 } },
  }));

const COUNTS = NAMES.map((reader) => ({
  ...{ reader, answered: 1, total: 1, input: 0, output: 0 },
  open: [],
}));
const collected = (all: Partial<Collected>): Collected => ({
  ...{ reads: [], changes: [], rows: [], counts: COUNTS },
  ...all,
});

/** The first round with both wordings right but for what `right` says. */
function first(
  right: Right,
  kept: readonly [marks: number, blocks: number] = [1000, 1000],
): string {
  const changes = [
    ...changed("change", "marks", [20, kept[0]]),
    ...changed("change", "blocks", [20, kept[1]]),
  ];
  const { base, decisions, today, mixed } = winnerOf(
    collected({ reads: reads(["today", "marks", "blocks"], right), changes }),
  );
  const letters = decisions.map(({ winner }) => (winner === "marks" ? "M" : "B")).join("");
  return [base, letters, mixed ? "mixed" : "", ...today.map(({ ask }) => ask)]
    .filter(Boolean)
    .join(" ");
}

/** Wrong in one form, for the first so many questions of a kind and for some readers. */
const misses =
  (form: FormName, asks: readonly Ask[], count: number, who: readonly string[] = NAMES): Right =>
  (one) =>
    one.form === form && asks.includes(one.ask) && one.nth < count && who.includes(one.reader)
      ? 0
      : 1;

const A: readonly Ask[] = ["inside", "twins", "count", "kind", "words"];

/** The full round, with the winner and HTML right but for what `right` says. */
function full(right: Right, small: readonly [done: number, kept: number] = [20, 1000]): string {
  const rows = changed("ten-small", "ours", small);
  return limitsOf(collected({ reads: reads(["ours", "html"], right), rows }))
    .filter(({ passed }) => !passed)
    .map(({ name }) => name)
    .join("");
}

/** The limits that can't be decided while one reader hasn't answered a call. */
function waiting(task: Task, form: FormName): string {
  const call: Call = { task, form, drawing: "03-one-chat", run: 1, step: 1 };
  const counts = COUNTS.map((one, at) => (at === 0 ? { ...one, answered: 0, open: [call] } : one));
  return limitsOf(collected({ reads: reads(["ours", "html"], () => 1), counts }))
    .filter(({ passed }) => passed === undefined)
    .map(({ name }) => name)
    .join("");
}

/** Whether typed code is too far behind the winner's text. `kept` is out of a thousand. */
function typed(right: Right, kept: readonly [text: number, code: number] = [1000, 1000]): string {
  const changes = [
    ...changed("change", "ours", [20, kept[0]]),
    ...changed("change", "typed", [20, kept[1]]),
  ];
  const found = typedOf(collected({ reads: reads(["ours", "typed"], right), changes }), "ours");
  return found?.tooFar === false ? "fine" : "too far";
}

const both =
  (...all: readonly Right[]): Right =>
  (one) =>
    Math.min(...all.map((right) => right(one)));

/** What happens, what comes out, and what should. */
type Case = readonly [what: string, found: string, wanted: string];

const winners = (): readonly Case[] => [
  ["both are equal", first(() => 1), "marks MMMMMMMM"],
  ["Blocks is 2 points ahead", first(misses("marks", A, 1)), "blocks BBBBBBBB"],
  [
    "Blocks is ahead, but spoils 3 points more of the rest",
    first(misses("marks", A, 1), [1000, 970]),
    "marks BMMMMMMM mixed",
  ],
  [
    "Blocks has 5 more answers in states",
    first(both(misses("marks", ["state"], 1), misses("marks", ["state"], 2, NAMES.slice(0, 1)))),
    "marks MMMMBMMM mixed",
  ],
  ["Blocks has 4 more answers in states", first(misses("marks", ["state"], 1)), "marks MMMMMMMM"],
  [
    "Blocks has 4 more in states, all of them from one reader",
    first(misses("marks", ["state"], 4, NAMES.slice(0, 1))),
    "marks MMMMMMMM",
  ],
  [
    "Blocks is 2 points ahead, and Marks has 5 more answers in what goes on",
    first(
      both(
        misses("marks", A, 2),
        misses("blocks", ["grows"], 1),
        misses("blocks", ["grows"], 2, NAMES.slice(0, 1)),
      ),
    ),
    "blocks BBMBBBBB mixed",
  ],
  [
    "today's form wins what stands side by side",
    first(both(misses("marks", ["next"], 2), misses("blocks", ["next"], 2))),
    "marks MMMMMMMM mixed next",
  ],
];

const limits = (): readonly Case[] => [
  ["a guess is open", waiting("guess", "ours"), ""],
  ["a call about typed code is open", waiting("read", "typed"), ""],
  ["a call about the winner is open", waiting("read", "ours"), "ABD"],
  ["a call about HTML is open", waiting("read", "html"), "B"],
  ["a call in a row of small changes is open", waiting("ten-small", "ours"), "C"],
  ["everything is right", full(() => 1), ""],
  [
    "one reader has only 79% right",
    full(misses("ours", [...A, "next"], 6, ["gemini-small"])),
    "ABD",
  ],
  ["two of twenty changes are wrong", full(() => 1, [18, 1000]), ""],
  // Three spoiled boxes of 66 leave 95.5%, and nobody would have noticed.
  ["three of twenty changes are wrong, and 95.5% are left", full(() => 1, [17, 955]), "C"],
  ["94.9% are left", full(() => 1, [20, 949]), "C"],
  [
    "one family misses three of ten in a kind, all together 85%",
    full(misses("ours", ["many"], 3, ["gemini-small", "gemini-large"])),
    "D",
  ],
  [
    "HTML is better where it has words of its own, and equal over all kinds",
    full(both(misses("ours", ["size", "grows"], 2), misses("html", ["ends", "many"], 2))),
    "B",
  ],
];

const code = (): readonly Case[] => [
  ["typed code is as good as the text", typed(() => 1), "fine"],
  ["typed code leaves 5 points less", typed(() => 1, [1000, 950]), "fine"],
  ["typed code leaves 5.1 points less", typed(() => 1, [1000, 949]), "too far"],
  ["typed code reads 4.7 points worse", typed(misses("typed", ["next", "many"], 4)), "fine"],
  [
    "typed code reads 5.3 points worse",
    typed(both(misses("typed", ["next"], 5), misses("typed", ["many"], 4))),
    "too far",
  ],
  [
    "typed code reads 9.4 points worse in one family, and 4.7 over all readers",
    typed(misses("typed", ["next", "many"], 8, NAMES.slice(2))),
    "fine",
  ],
];

export function rules(): Found {
  const all = [...winners(), ...limits(), ...code()];
  const small = collected({ reads: reads(["marks"], () => 1) });
  const again = collected({ reads: reads(["ours"], misses("ours", ["next"], 1)) });
  const proof = proofOf(small, again, "marks");
  const open = limitsOf(collected({ reads: reads(["ours", "html"], () => 1), counts: [] }));
  return {
    said: `${all.length} tallies at the edge of the rules for the winner, the limits and typed code`,
    wrong: [
      ...all
        .filter(([, found, wanted]) => found !== wanted)
        .map(([what, found, wanted]) => `when ${what}, "${found}" comes out and not "${wanted}"`),
      ...(proof && proof.ours < proof.base ? [] : ["a mixed winner that is behind isn't noticed"]),
      ...(open.every(({ passed }) => passed === undefined) ? [] : ["a limit is decided too early"]),
    ],
  };
}

/** Right in two of three runs is two thirds of an answer. */
export function averaged(): Promise<Found> {
  return inFolder(async (home) => {
    const asked = new Map<string, number>();
    const sometimes = {
      ...knows,
      ask: async (...[prompt, stop, right]: Parameters<typeof knows.ask>) => {
        const times = (asked.get(prompt.text) ?? 0) + 1;
        asked.set(prompt.text, times);
        const reply = await knows.ask(prompt, stop, right);
        return times === 3 ? { ...reply, answer: "I'd rather not say" } : reply;
      },
    };
    await new Runner(options(home, "1", [sometimes])).run();
    const [round] = [...writeResults(home).values()];
    const wrong = (round?.reads ?? []).filter(({ right }) => Math.abs(right - 2 / 3) > 1e-9);
    const forms = ["today", "marks", "blocks", "typed"] as const;
    const total = [...makePapers("1").values()]
      .flatMap(({ questions: items }) => forms.map((form) => itemsFor(items, form).length))
      .reduce((sum, count) => sum + count, 0);
    return {
      said: `${round?.reads.length} questions, right in two of three runs: two thirds of an answer each`,
      wrong: [
        ...(round?.reads.length === total ? [] : ["not every question was read"]),
        ...wrong.slice(0, 3).map(({ right, question }) => `${right} for "${question.text}"`),
      ],
    };
  });
}
