// Small changes as somebody writes them: one a line, with short addresses. Whatever is meant
// without a doubt gets done. What nobody understands is left out, and the answer names it.
import {
  act,
  attempt,
  type Change,
  type Did,
  inWhich,
  type Parts,
  pick,
  Refused,
  type Step,
  type Where,
} from "#bones/act";
import { around, entryAt, fits, isIn, join, nameIn, outerOf, seek, short } from "#bones/address";
import { none, withAddresses, withFacts, withInside } from "#bones/anew";
import { type ChangedTree, change as changeByData, inTurn } from "#bones/change";
import { withKnownNames } from "#bones/line-names";
import {
  arrowLine,
  besideField,
  canonicalVerb,
  IS_CHANGE,
  isOwnLine,
  splitMove,
  splitSwap,
  swapBoxes,
  unlisted,
  type Verb,
  verbIn,
} from "#bones/line-verbs";
import { boxInOrder, forFields, type Look, type Lost, type Written } from "#bones/resolve";
import {
  type Fail,
  Hints,
  named,
  readArrow,
  readRows,
  type Row,
  rowsIn,
  sayLost,
  type WrongLine,
} from "#bones/text";
import {
  type Arrow,
  asOf,
  type Box,
  entries,
  type Entry,
  type Facts,
  isForPages,
  isSame,
  type Near,
  type Tree,
} from "#bones/tree";
import {
  bare,
  FROM_THE_END,
  head,
  leftOut,
  nearestOf,
  type Piece,
  readFact,
  readPieces,
  type Said,
  saidWith,
  split,
  together,
  unknown,
} from "#bones/words";

export type { WrongLine } from "#bones/text";

export { arrowLine, canonicalVerb, IS_CHANGE, splitMove, splitSwap, unlisted, withKnownNames };
/** What a line could look like that says too little. */
const LIKE: Readonly<Record<Verb, string>> = {
  add: "add Toolbar.Save: button",
  set: "set Save: 120 wide, not many",
  move: "move Save: into Toolbar, first",
  rename: "rename Save: Keep",
  remove: "remove Save",
};

/**
 * Does changes one after another: data from a board, or lines from somebody who writes. One that can't be done
 * changes nothing, and the others are done all the same. Lines may name a box by a short address, but data has
 * to name it exactly.
 */
export function change(tree: Tree, changes: readonly Change[] | string): ChangedTree {
  if (typeof changes !== "string") {
    return changeByData(tree, changes);
  }
  const wrong: WrongLine[] = [];
  const failAt: Fail = (line, what) => {
    wrong.push({ line, what });
  };
  const hints = new Hints();
  const turns = asksIn(withKnownNames(tree, changes)).map(
    (ask) =>
      [
        ask.line,
        (now: Tree, known: Parts) => answerTo(now, ask, { failAt, hints, known }),
      ] as const,
  );
  const answer = inTurn(tree, turns, wrong);
  const all = [...answer.wrong, ...hints.in(answer.tree, (path) => now(answer.moved, path))];
  return {
    ...answer,
    did: answer.did.map((one) => ({ ...one, ...sayHole(answer, one) })),
    wrong: all.sort((a, b) => a.line - b.line),
  };
}
/**
 * Whoever takes a box out of its page makes a part, and mostly the page shall go on showing it. Without another line, there
 * is a hole.
 */
function sayHole({ tree, moved }: ChangedTree, { says, done, back }: Did): Partial<Did> {
  const [old] = back;
  if (done.do !== "move" || done.into !== "" || old?.do !== "move" || old.into === "") {
    return {};
  }
  const [was, part] = [done.box, now(moved, done.box)];
  const box = entryAt(tree, part)?.box;
  const isHole = entryAt(tree, was) === undefined && entryAt(tree, around(was)) !== undefined;
  if (!box || !isHole || !isForPages(box)) {
    return {};
  }
  const { place } = old;
  const isAfter = typeof place === "object" && "after" in place;
  const where =
    box.over === undefined ? (isAfter ? `, after ${nameIn(place.after)}` : ", first") : "";
  return { says: `${says}. Its old place shows it with: add ${was}: same as ${part}${where}` };
}
const now = (moved: ChangedTree["moved"], path: string): string => moved.get(path) ?? path;

/** A line that asks for something, and the rows below an "add": the boxes in the new one. */
export interface Ask {
  readonly line: number;
  readonly said: string;
  readonly below: readonly Row[];
}
/** What a text asks for, one after another. */
export function asksIn(text: string): readonly Ask[] {
  const asks: Ask[] = [];
  const open: { readonly indent: number; readonly below: Row[] }[] = [];
  for (const { line, indent, text: raw } of rowsIn(text)) {
    const said = unlisted(raw);
    while ((open.at(-1)?.indent ?? -1) >= indent) {
      open.pop();
    }
    const block = open.at(-1);
    const arrow = readArrow(said) !== undefined;
    if (block && !arrow && !isOwnLine(said)) {
      block.below.push({ line, indent, text: said.replace(/^(?:add|create) /, "") });
      continue;
    }
    const below: Row[] = [];
    // An arrow in a block is one more thing to add.
    asks.push({
      line,
      said: block && arrow && !IS_CHANGE.test(said) ? `add ${said}` : said,
      below,
    });
    if (/^(?:add|create) /.test(said) && !arrow) {
      open.push({ indent, below });
    }
  }
  return asks;
}

/** Who hears about a line. */
interface Hear {
  /** What is left out of the rows below it. */
  readonly failAt: Fail;
  /** In which states it shows a part. Only once all lines are done, one knows whether that part has them. */
  readonly hints: Hints;
  /** What the lines before it have found out about parts. */
  readonly known: Parts;
}
/** A line that asks for something, taken apart. */
interface Line extends Hear {
  readonly tree: Tree;
  readonly line: number;
  /** The box that it names. */
  readonly address: string;
  /** What stands behind that name, cut at the commas. */
  readonly parts: readonly string[];
  readonly below: readonly Row[];
  /** Hears about every piece of this line that is left out. */
  readonly fail: (what: string) => void;
}
type Doing = Readonly<Record<Verb, (line: Line) => Step | undefined>>;
const ON_BOX: Doing = { add, set, move, rename, remove };

/** Does what a line asks for, or says why not. Nothing comes back when nothing of it was left. */
export function answerTo(
  tree: Tree,
  ask: Ask,
  hear: Hear,
): Step | readonly Step[] | Refused | undefined {
  const step = attempt(() => actOnLines(tree, ask, hear));
  const count = ask.below.length;
  if (count === 0 || !(step instanceof Refused)) {
    return step;
  }
  // Nobody shall look for what was to go into it.
  const { message } = step;
  const lines = count === 1 ? "line below it isn't" : `${count} lines below it aren't`;
  return new Refused(`${message}${message.endsWith("?") ? "" : "."} So the ${lines} done either`);
}
function actOnLines(tree: Tree, ask: Ask, hear: Hear): Step | readonly Step[] | undefined {
  const { line, below } = ask;
  const isKnown = (name: string): boolean =>
    typeof seek(tree, bare(name)) === "object" || typeof seek(tree, dotted(name)) === "object";
  const said = arrowLine(ask.said, isKnown) ?? ask.said;
  const [first = "", ...words] = said.split(" ");
  const rest = words.join(" ");
  if (first === "swap") {
    return swapBoxes(tree, rest, look);
  }
  const verb = verbIn(first);
  if (!verb) {
    refuseVerb(tree, first, said);
  }
  const arrow = readArrow(rest);
  if (arrow) {
    return act(tree, onArrow(tree, verb, arrow));
  }
  const [address, about] = verb === "move" ? splitMove(rest, isKnown) : head(rest);
  const parts = split(about);
  if (address === "" || (parts.length === 0 && verb !== "add" && verb !== "remove")) {
    throw tooLittle(verb);
  }
  const fail = (what: string): void => hear.failAt(line, what);
  return ON_BOX[verb]({ tree, line, address, parts, below, fail, ...hear });
}
function refuseVerb(tree: Tree, first: string, said: string): never {
  const [subject, about] = head(said);
  if (/^"(?:[^"\\]|\\.)*"$/.test(subject) && about !== "") {
    const own = named(subject, together(readPieces(split(about), () => {})));
    let why: string | undefined;
    boxInOrder(
      tree,
      "",
      own,
      () => "x",
      (lost) => {
        why = sayLost(lost);
      },
    );
    if (why?.startsWith("words with ")) {
      throw new Refused(why.replace(", like ", ", like add "));
    }
    throw new Refused(`A change starts with add, like \`add ${said}\``);
  }
  throw new Refused(
    `I don't know \`${first}\`. A change starts with add, set, move, rename or remove`,
  );
}
const tooLittle = (verb: Verb): Refused =>
  new Refused(`this says too little. It should look like \`${LIKE[verb]}\``);

function onArrow(tree: Tree, verb: Verb, arrow: Arrow): Change {
  if (verb === "move" || verb === "rename") {
    throw tooLittle(verb);
  }
  if (verb === "set") {
    throw new Refused("an arrow can only be added or removed. Add it again to change its words");
  }
  const [from, to] = [look(tree, arrow.from).path, look(tree, arrow.to).path];
  return { do: verb === "add" ? "connect" : "disconnect", arrow: { ...arrow, from, to } };
}

/** Adds a box, with all that stands below it. It's one change, and one takes it back. */
function add(line: Line): Step | undefined {
  const { tree, address, below, fail, failAt, hints } = line;
  const { into, name } = newIn(tree, address);
  const { spot, others } = readSpot(line, { into });
  const off = others.filter(isOff);
  // Whoever says "not" has a box in mind that is there. A second one would only be in the way.
  const [there] = off.length === 0 ? [] : fits(tree, join(spot.into ?? "", bare(name)));
  if (there) {
    const instead = `set ${short(tree, there.path)}: ${others.join(", ")}`;
    throw new Refused(`${there.path} is there already. To change it, write \`${instead}\``);
  }
  off.forEach((part) => fail(leftOut(part, "a new box has nothing to take away")));
  const on = others.filter((part) => !isOff(part));
  const own = named(name, together(readPieces(on, fail)));
  const { boxes, lineOf } = readRows(below, failAt);
  const raw = withInside(own, boxes);
  // A text for a field says by that where it goes.
  const isAnywhere = spot.into === undefined && spot.place === undefined;
  const at = (isAnywhere ? besideField(tree, own) : undefined) ?? spot;
  const target = at.into ?? "";
  const lineIn = (of: Box | Arrow): number => (of === raw ? line.line : lineOf(of));
  const tell = (lost: Lost): void => failAt(lineIn(lost.of), sayLost(lost));
  const written: Written = new Map();
  const box = boxInOrder(tree, target, raw, lookFrom(join(target, raw.name)), tell, written);
  const step = box && act(tree, { do: "add", ...at, box });
  // Only now it's sure that it comes in.
  hints.from(written, lineIn);
  return step;
}
/** The box that a new one goes into, and the name of the new one as it was written. */
function newIn(tree: Tree, address: string): { into: string | undefined; name: string } {
  // The name can stand in quotes, as in a text: Toolbar."Save"
  const names = (address.match(/(?:[^".]|"(?:[^"\\]|\\.)*")+/g) ?? []).map((name) => name.trim());
  const name = names.pop() ?? "";
  // No name has a dot in it. So when its beginning is a box, this is an address in quotes. Some
  // write an address with > in it, and without quotes that can't mean anything else.
  const whole = dotted(address);
  const isPath = !name.includes('"') && name.includes(" > ");
  if (isPath || (/\.| > /.test(name) && typeof seek(tree, around(whole)) === "object")) {
    return { into: look(tree, around(whole)).path, name: nameIn(whole) };
  }
  return { into: names.length === 0 ? undefined : look(tree, names.join(".")).path, name };
}
const dotted = (address: string): string => bare(address).replaceAll(" > ", ".");
/** Finds what a new box points to. Where several fit, one of those that came with it is meant. */
const lookFrom =
  (path: string): Look =>
  (tree, address, from) => {
    // Neither the box itself nor what is in it can be what it lies over or stands beside.
    const isOther = (one: Entry): boolean => !isIn(one.path, from.path);
    const exact = entryAt(tree, address);
    const all = exact && isOther(exact) ? [exact] : [...fits(tree, address)].filter(isOther);
    const mine = all.filter((one) => isIn(one.path, path));
    return outerOf(all) ?? outerOf(mine) ?? meant(tree, address);
  };

function set({ tree, line, address, parts, fail, hints, known }: Line): Step | undefined {
  const entry = look(tree, address);
  const { box, path } = entry;
  const facts = parts.filter((part) => {
    if (isPlace(part)) {
      fail(leftOut(part, "that's what move is for"));
    }
    return !isPlace(part);
  });
  const others = facts.map((part) => (isFromStart(box, part) ? "scrolls" : part));
  const read = (some: readonly string[]): readonly Piece[] =>
    readPieces(some, fail, box).flatMap((piece) => wholePiece({ tree, fail }, entry, piece));
  const off = others.filter(isOff).flatMap((part) => {
    const word = part.replace(OFF, "");
    const said = saidWith(word, box) ?? read([word])[0]?.said;
    // "not text" takes nothing away from a button. And what isn't there needn't be taken.
    const isOther = Object.entries(said ?? {}).some(([key, value]) => {
      const has = box[key as keyof Facts];
      return key !== "near" && has !== undefined && !isSame(has, value);
    });
    if (isOther) {
      fail(leftOut(part, `${box.name} isn't that`));
    }
    return said && !isOther ? [said] : [];
  });
  const pieces = read(others.filter((part) => !isOff(part)));
  const step = eachThatCan(pieces, fail, (some) =>
    some.length + off.length === 0
      ? undefined
      : act(tree, { do: "set", box: path, ...changeOf(box, some, off) }, known),
  );
  hints.add({ line, path, as: pieces.flatMap(({ said }) => asOf(said)) });
  return step;
}
/** Takes a fact away: "not many". */
const OFF = /^not? /;
const isOff = (part: string): boolean => OFF.test(part);
/** Whoever says that it doesn't scroll from the end wants it to scroll all the same. */
const isFromStart = ({ scrolls }: Box, part: string): boolean =>
  scrolls === "from the end" && isOff(part) && part.replace(OFF, "") === FROM_THE_END;
/** The piece of a line about this box with whole addresses in it. When one means no box, the whole piece is left out. */
function wholePiece(
  { tree, fail }: Pick<Line, "tree" | "fail">,
  from: Entry,
  { text, said }: Piece,
): readonly Piece[] {
  let why: string | undefined;
  const raw = { name: "", ...said } as Box;
  const find = forFields(meant, tree);
  const { name: _none, ...whole } = withAddresses(raw, (address, isField) => {
    const other = find(tree, address, from, isField ? "for" : "over");
    why = typeof other === "string" ? other : why;
    return typeof other === "string" ? address : other.path;
  });
  if (why !== undefined) {
    fail(leftOut(text, why));
    return [];
  }
  return [{ text, said: whole }];
}
/** What a line says about a box, as a change. A place beside another box only replaces its own side. */
function changeOf(
  box: Box,
  pieces: readonly Piece[],
  off: readonly Said[],
): ReturnType<typeof pick> {
  const { near = [], ...said } = together(pieces);
  const gone = off.flatMap((one) => one.near ?? []);
  const stays = ({ side, to }: Near): boolean =>
    !near.some((one) => one.side === side) &&
    !gone.some((one) => one.side === side && one.to === to);
  const places = [...(box.near ?? []).filter(stays), ...near];
  const all: Said = { ...none(off.flatMap(Object.keys)), ...said, near: places };
  return pick(withFacts(box, all), Object.keys(all));
}
/** Does a change with as many pieces of its line as can be. The others are named. */
function eachThatCan(
  pieces: readonly Piece[],
  fail: Line["fail"],
  doIt: (some: readonly Piece[]) => Step | undefined,
): Step | undefined {
  const all = attempt(() => doIt(pieces));
  if (!(all instanceof Refused)) {
    return all;
  }
  let last = attempt(() => doIt([]));
  if (last instanceof Refused) {
    throw all;
  }
  // Something in it can't be. So they go in one by one, and each has to fit those before it.
  const some: Piece[] = [];
  for (const piece of pieces) {
    const next = attempt(() => doIt([...some, piece]));
    if (next instanceof Refused) {
      fail(leftOut(piece.text, next.message));
    } else {
      some.push(piece);
      last = next;
    }
  }
  return last;
}

function move(line: Line): Step | undefined {
  const { tree, address, fail } = line;
  const { path } = look(tree, address);
  const { others, spot } = readSpot(line, { home: around(path) });
  for (const part of others) {
    fail(readFact(part) ? leftOut(part, "that's what set is for") : unknown(part));
  }
  if (Object.keys(spot).length === 0) {
    throw tooLittle("move");
  }
  return act(tree, { do: "move", box: path, ...spot });
}

function rename({ tree, address, parts: [name = "", ...more], fail }: Line): Step | undefined {
  const { path } = look(tree, address);
  more.forEach((part) => fail(unknown(part)));
  return act(tree, { do: "rename", box: path, name: bare(name) });
}

function remove({ tree, address, parts, fail }: Line): Step | undefined {
  const { path } = look(tree, address);
  parts.forEach((part) => fail(leftOut(part, "one line removes one box")));
  return act(tree, { do: "remove", box: path });
}

const TOP = /^(?:(?:into|in|to|at|on) )?(?:the )?top level$/;
const INTO = /^(?:into|in|to) (?!front of )(.+)$/;
const BESIDE = /^(after|before) (.+)$/;
const isInto = (part: string): boolean => TOP.test(part) || INTO.test(part);
/** Whether a part of a line says where a box goes. */
export const isPlace = (part: string): boolean =>
  part === "first" || part === "last" || BESIDE.test(part) || isInto(part);

/** Where a box goes, and what else the line says. */
interface Spot {
  readonly spot: { readonly into?: string; readonly place?: Where };
  readonly others: readonly string[];
}
interface Known {
  /** The box that the address of a new one names. */
  readonly into?: string | undefined;
  /** The box that another one is in before it moves. */
  readonly home?: string;
}
function readSpot(line: Line, { into, home }: Known): Spot {
  const { tree, parts, fail } = line;
  const [inner, ...inners] = parts.filter(isInto);
  const [beside, ...besides] = parts.filter((part) => isPlace(part) && !isInto(part));
  for (const part of [...inners, ...besides]) {
    fail(leftOut(part, "the line says another place too"));
  }
  const target = inner === undefined ? into : readInto(line, inner, into);
  const others = parts.filter((part) => !isPlace(part));
  const spot = target === undefined ? {} : { into: target };
  const [, side, address] = BESIDE.exec(beside ?? "") ?? [];
  if (beside === undefined || address === undefined) {
    const place = beside === "first" ? "first" : "last";
    return { spot: beside === undefined ? spot : { ...spot, place }, others };
  }
  const neighbor = neighborIn(tree, bare(address), target, home);
  if (neighbor) {
    const { path } = neighbor;
    const place = side === "after" ? { after: path } : { before: path };
    return { spot: { into: around(path), place }, others };
  }
  const where = inWhich(tree, target ?? "");
  fail(leftOut(beside, `no box ${where} is called "${bare(address)}"`));
  return { spot: { ...spot, place: "last" }, others };
}
/** The box that "into Head" names. When an address names one too, the one further in says more. */
function readInto({ tree, fail }: Line, part: string, known: string | undefined): string {
  const address = INTO.exec(part)?.[1] ?? "";
  // A box can really be called "top level".
  const isTop = TOP.test(part) && typeof seek(tree, bare(address)) === "string";
  const into = isTop ? "" : look(tree, address).path;
  if (known === undefined || isIn(into, known)) {
    return into;
  }
  if (!isIn(known, into)) {
    fail(leftOut(part, "the address says another place"));
  }
  return known;
}
/** The neighbor that a line names: right in the box where both should be, somewhere in it, or anywhere. */
function neighborIn(
  tree: Tree,
  address: string,
  into: string | undefined,
  home = "",
): Entry | undefined {
  const box = into ?? home;
  const found = seek(tree, address);
  const right =
    typeof found === "object" && around(found.path) === box
      ? found
      : entryAt(tree, join(box, address));
  if (right) {
    return right;
  }
  if (into === undefined) {
    return look(tree, address);
  }
  return [seek(tree, `${into}.${address}`), found].find(
    (one): one is Entry => typeof one === "object" && isIn(around(one.path), into),
  );
}

/** The box that an address means, or a sentence that says why there is none. */
function meant(tree: Tree, address: string): Entry | string {
  const found = seek(tree, address);
  if (typeof found === "object") {
    return found;
  }
  // The right name in the wrong place, or a name that is nearly right.
  const names = new Set(entries(tree).map(({ box }) => box.name));
  const near = nearestOf(nameIn(address), [...names]);
  const [one, ...more] = near === undefined ? [] : fits(tree, near);
  return !one || more.length > 0 ? found : `${found}, did you mean "${short(tree, one.path)}"?`;
}
function look(tree: Tree, address: string): Entry {
  const [whole, found] = [seek(tree, dotted(address)), meant(tree, bare(address))];
  if (typeof found === "object") {
    return found;
  }
  if (typeof whole === "object") {
    return whole;
  }
  throw new Refused(found);
}
