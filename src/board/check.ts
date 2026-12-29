// Checks every stroke and hand that comes in from outside before a room touches it. Knows every
// kind, place, side and fact from `#bones`, refuses unknown fields of a stroke, caps sizes, and never throws.
import {
  checkAddress,
  checkBoxName,
  checkCoord,
  checkFreeText,
  checkId,
  checkList,
  checkPoint,
  type Dict,
  hasBadChars,
  isPlainArray,
  isPlainObject,
  MAX_COORD,
  MAX_NAME,
  MAX_WORDS,
  optField,
  unknownKey,
} from "#board/check-parts";
import type { Beside, Hand, Note, NoteStep, Sent } from "#board/wire";
import type { Change } from "#bones/act";
import { wrongLevel } from "#bones/address";
import { wrongState } from "#bones/names";
import { wrongDoes, wrongSize } from "#bones/resolve";
import { type Arrow, type Facts, KINDS, type Lines, type Near, PLACES, SIDES } from "#bones/tree";

export { MAX_COORD, MAX_NAME, MAX_WORDS };
export const MAX_CHANGES = 500;
/** What takes a stroke back can have more: each box that comes back brings its arrows, and each of those is a change. */
export const MAX_BACK = 5_000;
/** Whoever has pressed "undo" reads this. */
const TOO_MUCH_BACK =
  "Taking that back needs more than 5,000 changes, and that's too much in one go.";
export const MAX_STROKE_BOXES = 10_000;
export const MAX_PLACES = 500;
export const MAX_NOTES = 200;
export const MAX_DOES = 240;
export const MAX_NAMED = 50;
export const MAX_LINES = 20;
const MAX_NOT = 20;

type Keys<T> = Readonly<Record<keyof Required<T>, true>>;

const SENT_KEYS: Keys<Sent> = {
  ...{ id: true, page: true, at: true, changes: true },
  ...{ beside: true, undoes: true, whole: true },
};
const BESIDE_KEYS: Keys<Beside> = { places: true, notes: true };
const NOTE_KEYS: Keys<Note> = {
  ...{ id: true, says: true, on: true, at: true, by: true, asks: true, step: true },
};
const STEP_KEYS: Keys<NoteStep> = { n: true, shows: true, looks: true };
const NEAR_KEYS: Keys<Near> = { side: true, to: true, by: true };
const LINES_KEYS: Keys<Exclude<Lines, number>> = { upTo: true };
const ARROW_KEYS: Keys<Arrow> = { from: true, to: true, does: true };
const HAND_DOES: Readonly<Record<NonNullable<Hand["does"]>, true>> = {
  draws: true,
  carries: true,
  types: true,
  looks: true,
  thinks: true,
  waits: true,
};

function checkDraft(value: unknown): string | undefined {
  if (!isPlainArray(value) || value.length !== 4) {
    return "draft must be [x, y, wide, high]";
  }
  for (let i = 0; i < 4; i++) {
    const bad = checkCoord(`draft[${i}]`, value[i]);
    if (bad !== undefined) {
      return bad;
    }
  }
  return (value[2] as number) >= 0 && (value[3] as number) >= 0
    ? undefined
    : "draft size can't be below 0";
}

/** Two points, and the words beside them. */
function checkSpan(value: unknown): string | undefined {
  if (!isPlainArray(value) || value.length < 4 || value.length > 5) {
    return "a line must be [x, y, toX, toY], and maybe its words";
  }
  const [from, to, says = ""] = [value.slice(0, 2), value.slice(2, 4), value[4]];
  return (
    checkPoint("line", from) ??
    checkPoint("line", to) ??
    // It can be only a length, without any words.
    (says === "" ? undefined : checkId("the words of a line", says))
  );
}

const checkState = (v: unknown): string | undefined =>
  typeof v === "string" && v.length <= MAX_NAME && !hasBadChars(v)
    ? wrongState(v)
    : `onlyIn must be a state name of at most ${MAX_NAME} letters`;

const checkTrue = (label: string, v: unknown): string | undefined =>
  v === true ? undefined : `${label} can only be true`;

const checkPositiveSize = (word: string, v: unknown): string | undefined =>
  typeof v === "number" ? wrongSize(word, v) : `${word} must be a number`;

/** So many, or up to so many. */
const checkLines = (v: unknown): string | undefined =>
  isPlainObject(v)
    ? (unknownKey(v, LINES_KEYS, "lines") ?? checkPositiveSize("lines", v["upTo"]))
    : checkPositiveSize("lines", v);

const checkTurned = (v: unknown): string | undefined =>
  typeof v !== "number" || !Number.isInteger(v) || v === 0
    ? `turned wants a whole number other than 0, not ${String(v)}`
    : wrongSize("turned", Math.abs(v));

function checkNearItem(value: unknown, seen: Set<string>): string | undefined {
  if (!isPlainObject(value)) {
    return "near item must be an object";
  }
  const extra = unknownKey(value, NEAR_KEYS, "near");
  if (extra !== undefined) {
    return extra;
  }
  const side = value["side"];
  if (typeof side !== "string" || !(SIDES as readonly string[]).includes(side)) {
    return `unknown side "${String(side)}"`;
  }
  if (seen.has(side)) {
    return `"${side}" is said twice`;
  }
  seen.add(side);
  return (
    checkAddress(`near.${side}`, value["to"]) ??
    optField(value, "by", (v) => checkPositiveSize(side, v))
  );
}

function checkNearList(value: unknown): string | undefined {
  const seen = new Set<string>();
  return checkList(
    value,
    SIDES.length,
    `near must be a list of at most ${SIDES.length} sides`,
    (item) => checkNearItem(item, seen),
  );
}

const FACT_CHECKS: {
  readonly [K in keyof Required<Facts>]: (value: unknown) => string | undefined;
} = {
  kind: (v) =>
    typeof v === "string" && (KINDS as readonly string[]).includes(v)
      ? undefined
      : `unknown kind "${String(v)}"`,
  words: (v) => checkFreeText("words", v),
  example: (v) => checkTrue("example", v),
  row: (v) => checkTrue("row", v),
  wide: (v) => checkPositiveSize("wide", v),
  high: (v) => checkPositiveSize("high", v),
  lines: checkLines,
  thick: (v) => checkPositiveSize("thick", v),
  rest: (v) => checkTrue("rest", v),
  many: (v) => checkTrue("many", v),
  scrolls: (v) =>
    v === "from the end" || v === true ? undefined : 'scrolls can only be true or "from the end"',
  on: (v) => checkTrue("on", v),
  disabled: (v) => checkTrue("disabled", v),
  over: (v) => checkAddress("over", v),
  at: (v) =>
    typeof v === "string" && (PLACES as readonly string[]).includes(v)
      ? undefined
      : `unknown place "${String(v)}"`,
  near: checkNearList,
  turned: checkTurned,
  same: (v) => checkAddress("same", v),
  onlyIn: (v) =>
    isPlainArray(v)
      ? v.length < 2
        ? "onlyIn as a list needs at least 2 states"
        : checkList(v, MAX_NOT, `onlyIn can list at most ${MAX_NOT} states`, checkState)
      : checkState(v),
};

function checkFactsObject(obj: Dict, skipBoxKeys = false): string | undefined {
  for (const key of Object.keys(obj)) {
    if (skipBoxKeys && (key === "name" || key === "inside")) {
      continue;
    }
    if (!Object.hasOwn(FACT_CHECKS, key)) {
      return `unknown fact "${key}"`;
    }
    const why = FACT_CHECKS[key as keyof Facts](obj[key]);
    if (why !== undefined) {
      return why;
    }
  }
  return undefined;
}

function checkBox(value: unknown, level: number, budget: { boxes: number }): string | undefined {
  const tooDeep = wrongLevel(level);
  if (tooDeep !== undefined) {
    return tooDeep;
  }
  if (!isPlainObject(value)) {
    return "box must be an object";
  }
  budget.boxes += 1;
  if (budget.boxes > MAX_STROKE_BOXES) {
    return `a stroke can add at most ${MAX_STROKE_BOXES} boxes`;
  }
  return (
    checkBoxName("box.name", value["name"]) ??
    checkFactsObject(value, true) ??
    optField(value, "inside", (inside) =>
      checkList(inside, MAX_STROKE_BOXES, "inside must be a list of boxes", (kid) =>
        checkBox(kid, level + 1, budget),
      ),
    )
  );
}

function checkWhere(value: unknown): string | undefined {
  if (value === "first" || value === "last") {
    return undefined;
  }
  if (!isPlainObject(value)) {
    return 'place must be "first", "last", { after } or { before }';
  }
  const keys = Object.keys(value);
  const [only] = keys;
  return keys.length === 1 && (only === "after" || only === "before")
    ? checkAddress(`place.${only}`, value[only])
    : 'place must have only "after" or "before"';
}

function checkArrow(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "arrow must be an object";
  }
  const head =
    unknownKey(value, ARROW_KEYS, "arrow") ??
    checkAddress("arrow.from", value["from"]) ??
    checkAddress("arrow.to", value["to"]);
  if (head !== undefined) {
    return head;
  }
  const does = value["does"];
  return typeof does === "string" && does.length <= MAX_DOES && !hasBadChars(does)
    ? wrongDoes(does)
    : `arrow.does must be a text of at most ${MAX_DOES} letters`;
}

type ChangeOf<V extends Change["do"]> = Extract<Change, { readonly do: V }>;

const ADD_KEYS: Keys<ChangeOf<"add">> = { do: true, into: true, box: true, place: true };
const SET_KEYS: Keys<ChangeOf<"set">> = { do: true, box: true, facts: true, not: true };
const MOVE_KEYS: Keys<ChangeOf<"move">> = { do: true, box: true, into: true, place: true };
const RENAME_KEYS: Keys<ChangeOf<"rename">> = { do: true, box: true, name: true };
const REMOVE_KEYS: Keys<ChangeOf<"remove">> = { do: true, box: true, ifEmpty: true };
const CONNECT_KEYS: Keys<ChangeOf<"connect">> = { do: true, arrow: true };
const DISCONNECT_KEYS: Keys<ChangeOf<"disconnect">> = { do: true, arrow: true };

const checkNotList = (value: unknown): string | undefined =>
  checkList(value, MAX_NOT, `not must be a list of at most ${MAX_NOT} fact names`, (item) =>
    typeof item === "string" && Object.hasOwn(FACT_CHECKS, item)
      ? undefined
      : `unknown fact "${String(item)}" in not`,
  );

const CHANGE_CHECKS: Readonly<
  Record<Change["do"], (obj: Dict, budget: { boxes: number }) => string | undefined>
> = {
  add(obj, budget) {
    const head =
      unknownKey(obj, ADD_KEYS, "add") ??
      optField(obj, "into", (v) => checkAddress("into", v, true)) ??
      optField(obj, "place", checkWhere);
    if (head !== undefined) {
      return head;
    }
    const into = typeof obj["into"] === "string" ? obj["into"] : "";
    return checkBox(obj["box"], into === "" ? 0 : into.split(".").length, budget);
  },
  set(obj) {
    const head = unknownKey(obj, SET_KEYS, "set") ?? checkAddress("box", obj["box"]);
    if (head !== undefined) {
      return head;
    }
    const facts = obj["facts"];
    if (!isPlainObject(facts)) {
      return "facts must be an object";
    }
    return checkFactsObject(facts) ?? optField(obj, "not", checkNotList);
  },
  move: (obj) =>
    unknownKey(obj, MOVE_KEYS, "move") ??
    checkAddress("box", obj["box"]) ??
    optField(obj, "into", (v) => checkAddress("into", v, true)) ??
    optField(obj, "place", checkWhere),
  rename: (obj) =>
    unknownKey(obj, RENAME_KEYS, "rename") ??
    checkAddress("box", obj["box"]) ??
    checkBoxName("name", obj["name"]),
  remove: (obj) =>
    unknownKey(obj, REMOVE_KEYS, "remove") ??
    checkAddress("box", obj["box"]) ??
    optField(obj, "ifEmpty", (v) => checkTrue("ifEmpty", v)),
  connect: (obj) => unknownKey(obj, CONNECT_KEYS, "connect") ?? checkArrow(obj["arrow"]),
  disconnect: (obj) => unknownKey(obj, DISCONNECT_KEYS, "disconnect") ?? checkArrow(obj["arrow"]),
};

function checkChange(value: unknown, budget: { boxes: number }): string | undefined {
  if (!isPlainObject(value)) {
    return "change must be an object";
  }
  const verb = value["do"];
  return typeof verb === "string" && Object.hasOwn(CHANGE_CHECKS, verb)
    ? CHANGE_CHECKS[verb as Change["do"]](value, budget)
    : `unknown change "${String(verb)}"`;
}

/** What a step shows, or looks at. */
const checkNamed = (
  label: string,
  value: unknown,
  each: (name: string) => string | undefined,
): string | undefined =>
  checkList(value, MAX_NAMED, `${label} must be a list of at most ${MAX_NAMED} addresses`, (one) =>
    typeof one === "string" ? each(one) : `${label} must be addresses`,
  );
/** A box or a state by its address, or an arrow by its name, and that has two of them. */
function checkShown(name: string): string | undefined {
  const ends = name.split(" -> ");
  return ends.length > 2
    ? "step.shows: an arrow goes from one box to another"
    : ends.map((end) => checkAddress("step.shows", end)).find((why) => why !== undefined);
}
function checkStep(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "note.step must be an object";
  }
  return (
    unknownKey(value, STEP_KEYS, "step") ??
    checkCoord("step.n", value["n"]) ??
    optField(value, "shows", (v) => checkNamed("step.shows", v, checkShown)) ??
    optField(value, "looks", (v) =>
      checkNamed("step.looks", v, (name) => checkAddress("step.looks", name, true)),
    )
  );
}

function checkNote(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "note must be an object";
  }
  return (
    unknownKey(value, NOTE_KEYS, "note") ??
    checkId("note.id", value["id"]) ??
    (value["says"] === null ? undefined : checkFreeText("note.says", value["says"])) ??
    optField(value, "on", (v) => checkAddress("note.on", v)) ??
    optField(value, "at", (v) => checkPoint("note.at", v)) ??
    optField(value, "by", (v) => checkId("note.by", v)) ??
    optField(value, "asks", (v) => checkTrue("note.asks", v)) ??
    optField(value, "step", (v) =>
      Object.hasOwn(value, "on") || Object.hasOwn(value, "at")
        ? "a step stands at no box and at no place"
        : checkStep(v),
    )
  );
}

function checkPlaces(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "beside.places must be an object";
  }
  const keys = Object.keys(value);
  if (keys.length > MAX_PLACES) {
    return `beside.places can hold at most ${MAX_PLACES} entries`;
  }
  for (const key of keys) {
    const spot = value[key];
    const why =
      checkAddress("beside.places", key) ??
      (spot === null ? undefined : checkPoint(`beside.places.${key}`, spot));
    if (why !== undefined) {
      return why;
    }
  }
  return undefined;
}

function checkBeside(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "beside must be an object";
  }
  return (
    unknownKey(value, BESIDE_KEYS, "beside") ??
    optField(value, "places", checkPlaces) ??
    optField(value, "notes", (notes) =>
      checkList(
        notes,
        MAX_NOTES,
        `beside.notes must be a list of at most ${MAX_NOTES} remarks`,
        checkNote,
      ),
    )
  );
}

function checkChangesPayload(
  changes: unknown,
  beside: unknown,
  hasBeside: boolean,
  undoes: unknown,
  hasUndoes: boolean,
): string | undefined {
  const budget = { boxes: 0 };
  const most = hasUndoes ? MAX_BACK : MAX_CHANGES;
  if (hasUndoes && isPlainArray(changes) && changes.length > most) {
    return TOO_MUCH_BACK;
  }
  return (
    checkList(changes, most, `changes must be a list of at most ${most} changes`, (item) =>
      checkChange(item, budget),
    ) ??
    (hasBeside ? checkBeside(beside) : undefined) ??
    (hasUndoes ? checkId("undoes", undoes) : undefined)
  );
}

function checkSentInner(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "stroke must be an object";
  }
  const head =
    unknownKey(value, SENT_KEYS, "stroke") ??
    checkId("id", value["id"]) ??
    checkId("page", value["page"]);
  if (head !== undefined) {
    return head;
  }
  const at = value["at"];
  if (typeof at !== "number" || !Number.isSafeInteger(at) || at < 0) {
    return "at must be a whole number from 0 on";
  }
  const whole = optField(value, "whole", (v) => checkTrue("whole", v));
  if (whole !== undefined) {
    return whole;
  }
  return checkChangesPayload(
    value["changes"],
    value["beside"],
    Object.hasOwn(value, "beside"),
    value["undoes"],
    Object.hasOwn(value, "undoes"),
  );
}

const HAND_CHECKS: {
  readonly [K in keyof Required<Hand>]: (value: unknown) => string | undefined;
} = {
  at: (v) => checkPoint("hand.at", v),
  box: (v) => checkAddress("hand.box", v),
  does: (v) => (typeof v === "string" ? undefined : "hand.does must be a word"),
  draft: checkDraft,
  lines: (v) =>
    checkList(v, MAX_LINES, `lines must be a list of at most ${MAX_LINES} lines`, checkSpan),
  words: (v) => checkFreeText("hand.words", v),
};

function checkHandInner(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "hand must be an object";
  }
  for (const key of Object.keys(value).filter(isOfHand)) {
    const why = HAND_CHECKS[key](value[key]);
    if (why !== undefined) {
      return why;
    }
  }
  return undefined;
}
const isOfHand = (key: string): key is keyof Hand => Object.hasOwn(HAND_CHECKS, key);

/**
 * What this version knows of a hand, or nothing when it isn't one. A newer page can say more, and nobody here can check
 * that, so nobody passes it on. A hand with nothing in it means that a page has gone. So one of which nothing is known only
 * looks.
 */
export function knownHand(hand: Hand): Hand | undefined {
  if (wrongHand(hand) !== undefined) {
    return undefined;
  }
  const all = Object.keys(hand);
  const known = all.filter(isOfHand).filter((key) => key !== "does" || isKnownDoing(hand.does));
  return known.length === 0 && all.length > 0
    ? { does: "looks" }
    : Object.fromEntries(known.map((key) => [key, hand[key]]));
}
const isKnownDoing = (does = ""): boolean => Object.hasOwn(HAND_DOES, does);

/**
 * What stands beside a stored drawing and would get lost, because this version doesn't know it. A step of a walk isn't among
 * that: it stays in one piece, with all that it says.
 */
export const unknownBeside = ({ notes = [], ...others }: Beside): readonly string[] =>
  [
    unknownKey(others, BESIDE_KEYS, "beside"),
    ...notes.map((note) => unknownKey({ ...note }, NOTE_KEYS, `note ${JSON.stringify(note.id)}`)),
  ].filter((why) => why !== undefined);

/** Says what is wrong with an incoming stroke, or nothing. Never throws. */
export function wrongSent(value: unknown): string | undefined {
  try {
    return checkSentInner(value);
  } catch {
    return "stroke could not be read";
  }
}

/** Checks local `Copy.make` inputs with the same rules as `wrongSent`. Never throws. */
export function wrongMake(
  changes: unknown,
  beside?: unknown,
  undoes?: unknown,
  hasBeside = beside !== undefined,
): string | undefined {
  try {
    return checkChangesPayload(changes, beside, hasBeside, undoes, undoes !== undefined);
  } catch {
    return "stroke could not be read";
  }
}

/**
 * Says what is wrong with an incoming hand, or nothing. `{}` means the page has gone. What only a newer version knows isn't
 * wrong. Never throws.
 */
export function wrongHand(value: unknown): string | undefined {
  try {
    return checkHandInner(value);
  } catch {
    return "hand could not be read";
  }
}
