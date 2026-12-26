// Which words win, and what passes. Every reader counts the same, however often it reads.
import type { Ask, Question } from "./ask";
import type { Call, Family, Task } from "./calls";
import type { Collected, Read, Rewritten } from "./collect";
import type { Share } from "./compare";
import type { FormName } from "./forms";

export type Wording = "marks" | "blocks";

/** The eight choices between the two wordings, and the kinds of question that judge each. */
export const CHOICES: readonly { letter: string; what: string; asks: readonly Ask[] }[] = [
  { letter: "A", what: "what comes first", asks: ["inside", "twins", "count", "kind", "words"] },
  { letter: "B", what: "side by side", asks: ["next"] },
  { letter: "C", what: "the rest of the room", asks: ["grows"] },
  { letter: "D", what: "any number", asks: ["many"] },
  { letter: "E", what: "states", asks: ["state"] },
  { letter: "F", what: "over something", asks: ["over"] },
  { letter: "G", what: "the same part again", asks: ["again"] },
  { letter: "H", what: "arrows", asks: ["ends", "starts", "between"] },
];

/**
 * How many more right answers it takes, over all readers, before the base's words give way to
 * others. With less, two equally good wordings would nearly always end up mixed by chance.
 */
const AHEAD = 5;
/** A little less, because a third of an answer has no end as a number. */
const isAhead = (by: number): boolean => by >= AHEAD - 1e-9;

/** The kinds that HTML has words of its own for, without our data attributes. */
const OWN: readonly Ask[] = [
  ...(["inside", "twins", "next", "count", "size", "grows"] as const),
  ...(["kind", "words", "scrolls", "over", "space"] as const),
];
const isOwn = ({ ask, reply }: Question): boolean =>
  // Only a data attribute says how thick something is.
  OWN.includes(ask) && !(ask === "space" && reply === "number");

const sum = (numbers: readonly number[]): number => numbers.reduce((all, one) => all + one, 0);

function byReader<T extends { reader: string }>(list: readonly T[]): Map<string, T[]> {
  const readers = new Map<string, T[]>();
  for (const one of list) {
    readers.set(one.reader, [...(readers.get(one.reader) ?? []), one]);
  }
  return readers;
}

/** The mean of all readers in percent, or nothing when nobody has answered. */
function mean(shares: readonly number[]): number | undefined {
  return shares.length === 0 ? undefined : (sum(shares) / shares.length) * 100;
}

const right = (reads: readonly Read[]): number => sum(reads.map((read) => read.right));

/** The right answers of each reader in percent. */
export const readersOf = (reads: readonly Read[]): Map<string, number> =>
  new Map([...byReader(reads)].map(([name, list]) => [name, (right(list) / list.length) * 100]));

/** The right answers in percent. */
export const share = (reads: readonly Read[]): number | undefined =>
  mean([...readersOf(reads).values()].map((one) => one / 100));

/** What is left or done of several drawings, in percent. */
export function shareOf(list: readonly Rewritten[], what: "done" | "kept"): number | undefined {
  const part = (shares: readonly Share[]): number =>
    sum(shares.map(({ same }) => same)) / Math.max(1, sum(shares.map(({ of }) => of)));
  return mean([...byReader(list).values()].map((own) => part(own.map((one) => one[what]))));
}

/** The questions that a reader answered in both forms. Anything else would be no comparison. */
function both(reads: readonly Read[], a: FormName, b: FormName): [Read[], Read[]] {
  const key = ({ reader, drawing, question }: Read): string =>
    [reader, drawing, question.text].join("\n");
  const only = (form: FormName): Map<string, Read> =>
    new Map(
      reads
        .filter((read) => read.task === "read" && read.form === form)
        .map((read) => [key(read), read]),
    );
  const [first, second] = [only(a), only(b)];
  const shared = [...first.keys()].filter((one) => second.has(one));
  const pick = (from: ReadonlyMap<string, Read>): Read[] =>
    shared.flatMap((one) => from.get(one) ?? []);
  return [pick(first), pick(second)];
}

const ofKind = (reads: readonly Read[], asks: readonly Ask[]): Read[] =>
  reads.filter(({ question }) => asks.includes(question.ask));

export interface Decision {
  readonly letter: string;
  readonly what: string;
  readonly asks: readonly Ask[];
  /** Right answers over all readers, and how many there could be. */
  readonly marks: number;
  readonly blocks: number;
  readonly of: number;
  readonly winner: Wording;
  readonly why: string;
}

export interface Winner {
  readonly base: Wording;
  readonly why: string;
  readonly decisions: readonly Decision[];
  /** Kinds where today's form did better than the words that won. */
  readonly today: readonly { ask: Ask; ahead: number }[];
  /** Whether it takes words from both. Then it has to read the first drawings once more. */
  readonly mixed: boolean;
}

/** The wording with more right answers, unless it spoils what nobody mentioned. */
function baseOf({ reads, changes }: Collected): { base: Wording; why: string } {
  const [marks, blocks] = both(reads, "marks", "blocks").map((one) => share(one) ?? 0) as [
    number,
    number,
  ];
  const kept = (form: Wording): number =>
    shareOf(
      changes.filter((one) => one.form === form),
      "kept",
    ) ?? 0;
  const ahead = Math.abs(marks - blocks);
  const more: Wording = blocks > marks ? "blocks" : "marks";
  const first: Wording = ahead >= 2 ? more : "marks";
  const other: Wording = first === "marks" ? "blocks" : "marks";
  const reason =
    ahead >= 2
      ? `it has ${ahead.toFixed(1)} points more right answers`
      : `only ${ahead.toFixed(1)} points lie between the two, and then it's Marks`;
  if (kept(other) - kept(first) >= 3) {
    return {
      base: other,
      why: `the other one keeps ${(kept(other) - kept(first)).toFixed(1)} points less of what nobody mentioned`,
    };
  }
  return { base: first, why: reason };
}

/** Makes the winner of the first round by its rules. */
export function winnerOf(first: Collected): Winner {
  const { base, why } = baseOf(first);
  const [marks, blocks] = both(first.reads, "marks", "blocks");
  const decisions = CHOICES.map(({ letter, what, asks }) => {
    const [m, b] = [ofKind(marks, asks), ofKind(blocks, asks)];
    const lead = right(m) - right(b);
    const [winner, reason]: [Wording, string] = isAhead(Math.abs(lead))
      ? [lead > 0 ? "marks" : "blocks", `${Math.abs(lead).toFixed(1)} more right answers`]
      : [base, "less than 5 answers apart, so the base's words stay"];
    return {
      letter,
      what,
      asks,
      marks: right(m),
      blocks: right(b),
      of: m.length,
      winner,
      why: reason,
    };
  });
  const today = (
    ["inside", "twins", "next", "count", "ends", "starts", "between", "size", "grows"] as const
  ).flatMap((ask) => {
    const won = decisions.find(({ asks }) => asks.includes(ask))?.winner ?? base;
    const [old, now] = both(first.reads, "today", won).map((reads) =>
      right(ofKind(reads, [ask])),
    ) as [number, number];
    return isAhead(old - now) ? [{ ask, ahead: old - now }] : [];
  });
  const mixed = today.length > 0 || decisions.some(({ winner }) => winner !== base);
  return { base, why, decisions, today, mixed };
}

export interface Limit {
  readonly name: string;
  readonly asks: string;
  readonly passed: boolean | undefined;
  readonly found: string;
}

const show = (value: number | undefined): string =>
  value === undefined ? "nothing yet" : `${value.toFixed(1)}%`;

/** The kinds that stay under 80%: over all readers, and over each family. */
export function weakKinds(reads: readonly Read[]): string[] {
  const families: (Family | undefined)[] = [
    undefined,
    ...new Set(reads.map(({ family }) => family)),
  ];
  return families.flatMap((family) => {
    const own = reads.filter((read) => family === undefined || read.family === family);
    return [...new Set(own.map(({ question }) => question.ask))].flatMap((ask) => {
      const value = share(ofKind(own, [ask])) ?? 100;
      return value < 80 ? [`${ask} ${show(value)}${family ? ` for ${family}` : ""}`] : [];
    });
  });
}

/**
 * Whether a limit has all the calls that it's made of. A guess without a drawing, for example,
 * belongs to none, so it may stay open.
 */
function isComplete(counts: Collected["counts"], needs: readonly (readonly [Task, FormName])[]) {
  const isNeeded = (call: Call): boolean =>
    needs.some(([task, form]) => call.task === task && call.form === form);
  return counts.length > 0 && !counts.some(({ open }) => open.some(isNeeded));
}

/** Holds the winner to the four limits. Nothing is waived: what needs help hasn't passed. */
export function limitsOf({ reads, rows, counts }: Collected): Limit[] {
  const alone = reads.filter(({ task, form }) => task === "read" && form === "ours");
  const [ours, html] = both(reads, "ours", "html");
  const own = (list: readonly Read[]): Read[] => list.filter(({ question }) => isOwn(question));
  const pairs = [
    [share(ours), share(html)],
    [share(own(ours)), share(own(html))],
  ].map(([a = 0, b = 0]) => [a, b] as const);
  const small = rows.filter(({ task }) => task === "ten-small");
  const [left, done] = [shareOf(small, "kept") ?? 0, shareOf(small, "done") ?? 0];
  const least = Math.min(...readersOf(alone).values(), 100);
  const weak = weakKinds(alone);
  const passed = (
    is: boolean,
    ...needs: readonly (readonly [Task, FormName])[]
  ): boolean | undefined => (isComplete(counts, needs) ? is : undefined);
  return [
    {
      name: "A",
      asks: "90% right with the winner alone, and no reader under 80%",
      passed: passed((share(alone) ?? 0) >= 90 && least >= 80, ["read", "ours"]),
      found: `${show(share(alone))}, the weakest reader ${show(least)}`,
    },
    {
      name: "B",
      asks: "never behind HTML by more than 1 point, also only where HTML has words of its own",
      passed: passed(
        pairs.every(([a, b]) => a >= b - 1),
        ["read", "ours"],
        ["read", "html"],
      ),
      found: pairs.map(([a, b]) => `${show(a)} against ${show(b)}`).join(", and "),
    },
    {
      name: "C",
      asks: "95% of a drawing left after ten changes and back, and 18 of the 20 done as asked",
      passed: passed(small.length > 0 && left >= 95 && done >= 90, ["ten-small", "ours"]),
      found: `${show(left)} left, ${((done / 100) * 20).toFixed(1)} of 20 done`,
    },
    {
      name: "D",
      asks: "no kind of question under 80%, over all readers and in each family",
      passed: passed(weak.length === 0, ["read", "ours"]),
      found:
        weak.length === 0
          ? "none under 80%"
          : `${weak.slice(0, 6).join(", ")}${weak.length > 6 ? `, and ${weak.length - 6} more` : ""}`,
    },
  ];
}

/** A winner that takes words from both wordings against its base, on the same questions. */
export function proofOf(
  first: Collected,
  again: Collected,
  base: Wording,
): { ours: number; base: number } | undefined {
  const [ours, own] = both([...first.reads, ...again.reads], "ours", base);
  return ours.length === 0 ? undefined : { ours: share(ours) ?? 0, base: share(own) ?? 0 };
}

/** The same thing from two texts, in percent. Nothing where nobody has answered. */
interface Pair {
  readonly text: number | undefined;
  readonly code: number | undefined;
}

/** How many points typed code may be behind the text. */
const ROOM = 5;
/** A little more, because a third of an answer has no end as a number. */
const isTooFar = (by: number): boolean => by > ROOM + 1e-9;

export interface Typed {
  readonly right: Pair;
  /** How much of what nobody mentioned is still the same after a change. */
  readonly kept: Pair;
  /** Whether it's too far behind in one of them. */
  readonly tooFar: boolean;
}

/**
 * A drawing is kept as typed code in a repository, and the short text is for the board and for
 * talking. This looks for a reason against it: more than 5 points behind the text, over all
 * readers, in reading or in what is left after a change.
 */
export function typedOf({ reads, changes }: Collected, text: FormName): Typed | undefined {
  const [own, code] = both(reads, text, "typed");
  if (own.length === 0) {
    return undefined;
  }
  const left = (form: FormName): number | undefined =>
    shareOf(
      changes.filter((one) => one.task === "change" && one.form === form),
      "kept",
    );
  const reading = { text: share(own), code: share(code) };
  const kept = { text: left(text), code: left("typed") };
  const tooFar = [reading, kept].some(
    (pair) => pair.text !== undefined && pair.code !== undefined && isTooFar(pair.text - pair.code),
  );
  return { right: reading, kept, tooFar };
}

/** The kinds of question in which typed code is too far behind the text, the worst first. */
export function behind({ reads }: Collected, text: FormName): string[] {
  const [own, code] = both(reads, text, "typed");
  return [...new Set(own.map(({ question }) => question.ask))]
    .map((ask) => ({
      ask,
      by: (share(ofKind(own, [ask])) ?? 0) - (share(ofKind(code, [ask])) ?? 0),
    }))
    .filter(({ by }) => isTooFar(by))
    .sort((a, b) => b.by - a.by)
    .map(({ ask, by }) => `${ask} by ${by.toFixed(1)}`);
}
