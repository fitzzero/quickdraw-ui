// The lines with which an agent writes a walk: one line is one step. `WALK_PAGE` explains them. The numbers in all lines of
// one message mean the steps as somebody has read them before that, so `remove step 6` never makes step 7 another one.
import { followNote, type Moved, now, onlyThere } from "#board/follow";
import type { Task } from "#board/split-lines";
import { type Step, stepsOf } from "#board/walk";
import { type Own, partOfStep, readOwn, type Where, whereIn } from "#board/walk-facts";
import { sayNamed } from "#board/walk-names";
import type { Note } from "#board/wire";
import { canonicalVerb, type WrongLine } from "#bones/lines";
import { isSame, type Tree } from "#bones/tree";
import { readFact, split } from "#bones/words";

const LINE =
  /^(?:(add|create|set|change|move|rename|remove|delete)\s+)?(step)(?:\s+(\d+))?(?=[\s:,"]|$)(.*)$/i;
/** Some say the place before the colon: `add step after 3: "Words"`. */
const PLACE_FIRST = /^((?:after|before)\s+(?:step\s+)?\d+|first|last)\s*:\s*/i;

/** A line about a step, taken apart. */
interface Asked {
  readonly verb: string;
  /** As it's written. A box can be called that as well. */
  readonly name: string;
  readonly isLower: boolean;
  readonly number: number | undefined;
  readonly parts: readonly string[];
}
function askedIn(said: string): Asked | undefined {
  const [all, verb = "", word = "", number, rest = ""] = LINE.exec(said) ?? [];
  if (all === undefined) {
    return undefined;
  }
  const about = rest.trim();
  const parts = split(about.replace(/^:/, "").trim().replace(PLACE_FIRST, "$1, "));
  // "Step 1 title" is the name of something else.
  if (!/^(?::|,|$)/.test(about) && partOfStep(parts[0] ?? "") === undefined) {
    return undefined;
  }
  return {
    verb: canonicalVerb(verb.toLowerCase()),
    ...{ name: number === undefined ? word : `${word} ${number}`, isLower: word === "step" },
    ...{ number: number === undefined ? undefined : Number(number), parts },
  };
}

/** Whether it says what only a step does. No drawing and hardly any sentence has something like that. */
export function saysStep(said: string): boolean {
  const asked = askedIn(said);
  return asked !== undefined && saysSo(asked);
}
function saysSo({ verb, isLower, number, parts }: Asked): boolean {
  const kinds = parts.map(partOfStep);
  if (kinds.includes("names") || kinds.includes("near")) {
    return verb !== "" || number !== undefined;
  }
  // A box can say words, too, and then mostly also what it is: `add Step 1: "Next", 300 wide`.
  const isBox = !isLower && parts.some((part, k) => !kinds[k] && readFact(part) !== undefined);
  const isWithNumber = number !== undefined || verb === "add";
  return kinds.includes("words") && isWithNumber && !isBox && verb !== "remove";
}
/**
 * Whether a line is about the walk. A box can be called "Step 1", too: `set Step 1: 300 high` is about that one. `isBox` says
 * whether there is one with this name.
 */
export function isAboutSteps(said: string, isBox: (name: string) => boolean): boolean {
  const asked = askedIn(said);
  return asked !== undefined && isAbout(asked, isBox);
}
function isAbout(asked: Asked, isBox: (name: string) => boolean): boolean {
  const { verb, name, isLower, number, parts } = asked;
  if (verb === "" || verb === "add") {
    return saysSo(asked) || (verb === "" && isLower && number !== undefined);
  }
  const kinds = parts.map(partOfStep);
  if (kinds.includes("names") || (verb === "move" && kinds.includes("near"))) {
    return true;
  }
  const saysMore =
    kinds.includes("words") || verb === "remove" || (verb === "move" && parts.some(whereIn));
  return number !== undefined && (isLower || saysMore) && !isBox(name);
}
/** The number of the step that a line takes away. */
export function removedBy(said: string): number | undefined {
  const { verb, number } = askedIn(said) ?? {};
  return verb === "remove" ? number : undefined;
}

/** A walk as the lines that write it. What isn't on the board any more is left out. */
export function writeSteps(tree: Tree, steps: readonly Step[]): string {
  const said = (names: readonly string[] = []): string =>
    names.flatMap((name) => sayNamed(tree, name) ?? []).join(", ");
  const lines = steps.map(({ says, shows, looks }, k) => {
    const [show, look] = [said(shows), said(looks)];
    const parts = [
      ...(show === "" ? [] : [`show ${show}`]),
      ...(look === "" ? [] : [`look at ${look}`]),
    ];
    const words = says === "" && parts.length > 0 ? [] : [JSON.stringify(says)];
    return `step ${k + 1}: ${[...words, ...parts].join(", ")}\n`;
  });
  return lines.join("");
}

/** A step while lines change it. One that is gone keeps its place, because others can go after it. */
interface Slot extends Own {
  readonly id: string;
  /** The number that these lines call it by. One that came without any has none. */
  readonly called: number | undefined;
  /** Its place among the others. One that is new, or goes somewhere else, has none yet. */
  n?: number | undefined;
  /** These lines have put it behind that one, or at the very beginning. */
  after?: Slot | "nothing" | undefined;
  isGone?: boolean;
}
export interface ToldSteps {
  /** Only those that are other ones now. */
  readonly notes: readonly Note[];
  readonly did: readonly string[];
  readonly wrong: readonly WrongLine[];
}
interface On {
  /** After all other changes of these lines, and where those have moved boxes. */
  readonly tree: Tree;
  readonly moved: Moved;
  /** All that stands beside the drawing, from before that. */
  readonly notes: Iterable<Note>;
  readonly newId: () => string;
}

/** Does what such lines say. One that is wrong changes nothing, and the others count all the same. */
export function tellSteps({ tree, moved, notes, newId }: On, lines: readonly Task[]): ToldSteps {
  const there = onlyThere(moved);
  const old = new Map(
    [...notes].flatMap((note) => (note.step ? [[note.id, followNote(note, there)] as const] : [])),
  );
  const walk = new Walked(stepsOf(old.values()), newId);
  const [said, wrong]: [Say[], WrongLine[]] = [[], []];
  for (const [line, text] of lines) {
    const asked = askedIn(text);
    const did =
      asked && walk.tell(asked, (parts) => readOwn(tree, (path) => now(path, moved), parts));
    if (typeof did === "function") {
      said.push(did);
    } else {
      wrong.push({ line, what: did ?? TOO_LITTLE });
    }
  }
  const numberOf = walk.numbers();
  return { notes: walk.notes(old), did: said.map((say) => say(numberOf)), wrong };
}
const TOO_LITTLE =
  'this says too little. It should look like `step 1: "What you say there", show Save, look at Toolbar`';

type NumberOf = (slot: Slot) => number | undefined;
/** What a line has done. It's said once all lines are done, with the numbers that the steps have then. */
type Say = (numberOf: NumberOf) => string;

/** All steps while lines change them. */
class Walked {
  private readonly slots: Slot[];
  private readonly byNumber: Map<number, Slot>;
  private readonly count: number;
  private readonly newId: () => string;

  constructor(steps: readonly Step[], newId: () => string) {
    this.slots = steps.map((step, k) => ({ ...step, called: k + 1 }));
    this.byNumber = new Map(this.slots.map((slot, k) => [k + 1, slot]));
    [this.count, this.newId] = [steps.length, newId];
  }

  /** What it has done, for whoever asks once all lines are done. Or else why it can't be. */
  tell(
    { verb, number, parts }: Asked,
    read: (parts: readonly string[]) => (Own & { readonly where?: Where }) | string,
  ): Say | string {
    const own = read(parts);
    if (typeof own === "string") {
      return own;
    }
    const { where, ...facts } = own;
    const isEmpty = Object.keys(facts).length === 0;
    if (verb === "" || verb === "add") {
      return isEmpty ? TOO_LITTLE : this.write(verb, number, facts, where);
    }
    const slot = this.at(number);
    if (typeof slot === "string") {
      return slot;
    }
    switch (verb) {
      case "remove":
        slot.isGone = isEmpty && !where;
        return slot.isGone ? () => `step ${slot.called} is gone` : "write `remove step 3`";
      case "move":
        return isEmpty && where ? this.move(slot, where) : "write `move step 3: after 5`";
      default:
        if (isEmpty || where) {
          return where ? isForMove(slot) : "write `set step 3: look at Save`";
        }
        Object.assign(slot, facts);
        return (numberOf) => `step ${numberOf(slot)} is another one now`;
    }
  }
  private write(
    verb: string,
    number: number | undefined,
    facts: Own,
    where: Where | undefined,
  ): Say | string {
    const known = number === undefined ? undefined : this.byNumber.get(number);
    if (known && verb === "add" && !where) {
      return `there is a step ${number} already. Say where the new one goes: \`add step: ..., after ${number}\``;
    }
    if (known && !where) {
      Object.assign(known, { ...{ says: "", shows: undefined, looks: undefined }, ...facts });
      known.isGone = false;
      return (numberOf) => `step ${numberOf(known)} is said anew`;
    }
    if (known && verb === "") {
      return isForMove(known);
    }
    const slot: Slot = { says: "", ...facts, id: this.newId(), called: known ? undefined : number };
    const why = where ? this.put(slot, where) : this.append(slot);
    if (why !== undefined) {
      return why;
    }
    if (slot.called !== undefined) {
      this.byNumber.set(slot.called, slot);
    }
    return (numberOf) =>
      slot.isGone ? "a new step is gone again" : `step ${numberOf(slot)} is new`;
  }
  private move(slot: Slot, where: Where): Say | string {
    const why = this.put(slot, where);
    return why ?? ((numberOf) => `step ${slot.called} is step ${numberOf(slot)} now`);
  }
  /** At the end, but in the order of the numbers that these lines have for new ones. */
  private append(slot: Slot): undefined {
    const { slots } = this;
    const { called = Infinity } = slot;
    let to = slots.length;
    // Mostly the lines are in order. Then this is over at once.
    for (let k = to - 1; k >= 0 && (slots[k]?.called ?? Infinity) > called; k--) {
      to = slots[k]?.called === undefined ? to : k;
    }
    slots.splice(to, 0, slot);
  }
  /** Two that go after the same one come in the order of their lines. */
  private put(slot: Slot, { side, number }: Where): string | undefined {
    const near = number === undefined ? undefined : this.at(number, true);
    if (typeof near === "string" || near === slot) {
      return typeof near === "string" ? near : `step ${number} can't stand ${side} itself`;
    }
    const { slots } = this;
    const from = slots.indexOf(slot);
    if (from !== -1) {
      slots.splice(from, 1);
    }
    [slot.n, slot.after] = [undefined, side === "after" ? (near ?? "nothing") : undefined];
    let to = near ? slots.indexOf(near) : side === "after" ? -1 : slots.length;
    if (side === "after") {
      to += 1;
      while (to < slots.length && slots[to]?.after === slot.after) {
        to += 1;
      }
    }
    slots.splice(to, 0, slot);
    return undefined;
  }
  private at(number: number | undefined, isAlsoGone = false): Slot | string {
    const slot = this.byNumber.get(number ?? 0);
    if (slot && (isAlsoGone || !slot.isGone)) {
      return slot;
    }
    if (slot) {
      return `step ${number} is gone already. All numbers mean the walk as it was before these lines`;
    }
    const { count } = this;
    const has = count === 0 ? "nobody has written any yet" : `the walk has ${count}`;
    return number === undefined
      ? "say which step, such as `step 3`"
      : `there is no step ${number}: ${has}`;
  }
  /** The numbers that all steps have in the end. */
  numbers(): NumberOf {
    const all = this.slots.filter(({ isGone }) => !isGone);
    const numbers = new Map(all.map((slot, k) => [slot, k + 1]));
    return (slot) => numbers.get(slot) ?? slot.called;
  }

  notes(old: ReadonlyMap<string, Note>): readonly Note[] {
    const all = this.slots.filter(({ isGone }) => !isGone);
    putInOrder(all);
    const ids = new Set(all.map(({ id }) => id));
    return [
      ...[...old.keys()].flatMap((id) => (ids.has(id) ? [] : [{ id, says: null }])),
      ...all.flatMap(({ id, says = "", n = 0, shows, looks }) => {
        const step = { n, ...(shows && { shows }), ...(looks && { looks }) };
        const note: Note = { ...old.get(id), id, says, step };
        return isSame(note, old.get(id)) ? [] : [note];
      }),
    ];
  }
}
const isForMove = ({ called }: Slot): string =>
  `where a step stands is for \`move step ${called}: after 5\``;

/** Gives each new one a number between those of its neighbors, so nobody else's step has to change. */
function putInOrder(all: readonly Slot[]): void {
  const isNew = all.map(({ n }) => n === undefined);
  let first = 0;
  for (let k = 0; k <= all.length; k++) {
    if (!isNew[k]) {
      between(all.slice(first, k), all[first - 1]?.n, all[k]?.n);
      first = k + 1;
    }
  }
  // After many of them in one place, there is no number left between two.
  const isFull = all.some(({ n = 0 }, k) => k > 0 && n <= (all[k - 1]?.n ?? 0));
  if (isFull && isNew.includes(true)) {
    all.forEach((slot, k) => {
      slot.n = k + 1;
    });
  }
}
function between(
  news: readonly Slot[],
  before: number | undefined,
  after: number | undefined,
): void {
  const start = before ?? (after === undefined ? 0 : after - news.length - 1);
  const each = after === undefined ? 1 : (after - start) / (news.length + 1);
  news.forEach((slot, k) => {
    slot.n = (after === undefined ? Math.floor(start) : start) + (k + 1) * each;
  });
}
