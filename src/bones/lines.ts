// Small changes as somebody writes them: one a line, with short addresses. Whatever is meant
// without a doubt gets done. What nobody understands is left out, and the answer names it.
import { act, attempt, type Change, Refused, type Step } from "#bones/act";
import { around, entryAt, fitting, isIn, join, nameIn, seek, short } from "#bones/address";
import type { Where } from "#bones/edit";
import { FENCE, named, readArrow } from "#bones/text";
import {
  type Arrow,
  type Box,
  entries,
  type Entry,
  type Facts,
  isSame,
  type Near,
  type Tree,
} from "#bones/tree";
import {
  bare,
  distance,
  head,
  leftOut,
  type Piece,
  readFact,
  readPieces,
  type Said,
  split,
  together,
  unknown,
} from "#bones/words";

const VERBS = ["add", "set", "move", "rename", "remove"] as const;
type Verb = (typeof VERBS)[number];
/** What a line could look like that says too little. */
const LIKE: Readonly<Record<Verb, string>> = {
  add: "add Toolbar.Save: button",
  set: "set Save: 120 wide, not many",
  move: "move Save: into Toolbar, first",
  rename: "rename Save: Keep",
  remove: "remove Save",
};
type Fail = (what: string) => void;
/** A line that asks for something, taken apart. */
interface Line {
  readonly tree: Tree;
  /** The box that it names. */
  readonly address: string;
  /** What stands behind that name, cut at the commas. */
  readonly parts: readonly string[];
  /** Hears about every piece that is left out. */
  readonly fail: Fail;
}
type Doing = Readonly<Record<Verb, (line: Line) => Step | undefined>>;
const ON_BOX: Doing = { add, set, move, rename, remove };

/** The lines that ask for something, by their number. */
export const linesIn = (
  text: string,
): readonly { readonly line: number; readonly said: string }[] =>
  text
    .split("\n")
    .map((raw, k) => ({ line: k + 1, said: plain(raw.trim()) }))
    .filter(({ said }) => said !== "");
/** Whoever gets a list with numbers often answers with one, and whoever writes code with its marks. */
const plain = (line: string): string =>
  FENCE.test(line) ? "" : line.replace(/^(?:[-*•]|\d+[.):]) +/, "").replace(/^`(.+)`$/, "$1");

/** Does what a line asks for, or throws a `Refused`. Nothing comes back when nothing of it was left. */
export function actOnLine(tree: Tree, line: string, fail: Fail): Step | undefined {
  const [first = "", ...words] = line.split(" ");
  const verb = VERBS.find((one) => one === first.toLowerCase());
  if (!verb) {
    throw new Refused(
      `I don't know \`${first}\`. A change starts with add, set, move, rename or remove`,
    );
  }
  const rest = words.join(" ");
  const arrow = readArrow(rest);
  if (arrow) {
    return act(tree, onArrow(tree, verb, arrow));
  }
  const [address, about] = head(rest);
  const parts = split(about);
  if (address === "" || (parts.length === 0 && verb !== "add" && verb !== "remove")) {
    throw tooLittle(verb);
  }
  return ON_BOX[verb]({ tree, address, parts, fail });
}
const tooLittle = (verb: Verb): Refused =>
  new Refused(`this says too little. It should look like \`${LIKE[verb]}\``);

function onArrow(tree: Tree, verb: Verb, arrow: Arrow): Change {
  if (verb === "move" || verb === "rename") {
    throw tooLittle(verb);
  }
  if (verb === "set") {
    throw new Refused(
      "an arrow can only be added or removed. Add it again to change its words. To lead it elsewhere, remove it and add another one",
    );
  }
  const [from, to] = [look(tree, arrow.from).path, look(tree, arrow.to).path];
  return { do: verb === "add" ? "connect" : "disconnect", arrow: { ...arrow, from, to } };
}

function add(line: Line): Step | undefined {
  const { tree, address, fail } = line;
  // The new name can stand in quotes, as in a text: Toolbar."Save"
  const names = (address.match(/(?:[^".]|"[^"]*")+/g) ?? []).map((name) => name.trim());
  const name = names.pop() ?? "";
  const into = names.length === 0 ? undefined : look(tree, names.join(".")).path;
  const { spot, others } = readSpot(line, { into });
  // A new box has nothing yet that a "not" could take away.
  const { pieces } = readFacts(tree, { name }, others, fail);
  return eachThatCan(pieces, fail, (some) =>
    act(tree, { do: "add", ...spot, box: named(name, together(some)) }),
  );
}

function set({ tree, address, parts, fail }: Line): Step | undefined {
  const { box, path } = look(tree, address);
  const others = parts.filter((part) => {
    if (isPlace(part)) {
      fail(leftOut(part, "it says where a box goes, and that's what move is for"));
    }
    return !isPlace(part);
  });
  const { pieces, off } = readFacts(tree, box, others, fail);
  return eachThatCan(pieces, fail, (some) =>
    some.length + off.length === 0
      ? undefined
      : act(tree, { do: "set", box: path, ...changeOf(box, some, off) }),
  );
}
/** What a line says about a box, as a change. A place beside another box only replaces its own side. */
function changeOf(
  box: Box,
  pieces: readonly Piece[],
  off: readonly Said[],
): { facts: Facts; not: readonly (keyof Facts)[] } {
  const { near = [], ...said } = together(pieces);
  const gone = off.flatMap((one) => one.near ?? []);
  const stays = ({ side, to }: Near): boolean =>
    !near.some((one) => one.side === side) &&
    !gone.some((one) => one.side === side && one.to === to);
  const places = [...(box.near ?? []).filter(stays), ...near];
  const all = new Map<string, unknown>([
    ...off.flatMap((one) => Object.keys(one)).map((fact) => [fact, undefined] as const),
    ...Object.entries(said),
    ...(near.length + gone.length === 0 ? [] : [["near", places] as const]),
  ]);
  const not = [...all].filter(([, value]) => value === undefined).map(([fact]) => fact);
  const facts = [...all].filter(([, value]) => value !== undefined);
  return { facts: Object.fromEntries(facts) as Facts, not: not as (keyof Facts)[] };
}

function move(line: Line): Step {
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

function rename({ tree, address, parts: [name = "", ...more], fail }: Line): Step {
  const { path } = look(tree, address);
  more.forEach((part) => fail(unknown(part)));
  return act(tree, { do: "rename", box: path, name: bare(name) });
}

function remove({ tree, address, parts, fail }: Line): Step {
  const { path } = look(tree, address);
  parts.forEach((part) => fail(leftOut(part, "one line removes one box")));
  return act(tree, { do: "remove", box: path });
}

/** Does a change with as many pieces of its line as can be. The others are named. */
function eachThatCan(
  pieces: readonly Piece[],
  fail: Fail,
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
/** Takes a fact away: "not many". */
const OFF = /^not? /;
/** The facts of a line with whole addresses in them, and the ones that it takes away. */
function readFacts(
  tree: Tree,
  box: Box,
  parts: readonly string[],
  fail: Fail,
): { pieces: readonly Piece[]; off: readonly Said[] } {
  const isOff = (part: string): boolean => OFF.test(part);
  const read = (some: readonly string[]): readonly Piece[] =>
    readPieces(some, fail).flatMap((piece) => wholePiece(tree, piece, fail));
  const off = parts.filter(isOff).flatMap((part) => {
    const [piece] = read([part.replace(OFF, "")]);
    if (!piece) {
      return [];
    }
    const { said } = piece;
    // "not text" takes nothing away from a button. And what isn't there needn't be taken.
    const isOther = Object.entries(said).some(([key, value]) => {
      const has = box[key as keyof Facts];
      return key !== "near" && has !== undefined && !isSame(has, value);
    });
    if (isOther) {
      fail(leftOut(part, `${box.name} isn't that`));
    }
    return isOther ? [] : [said];
  });
  return { pieces: read(parts.filter((part) => !isOff(part))), off };
}
function wholePiece(tree: Tree, piece: Piece, fail: Fail): readonly Piece[] {
  const { over, near: [place] = [], same } = piece.said;
  const address = over ?? place?.to ?? same;
  const other = address === undefined ? undefined : meant(tree, address);
  if (typeof other === "string") {
    fail(leftOut(piece.text, other));
    return [];
  }
  if (!other) {
    return [piece];
  }
  const { path } = other;
  const said = place ? { near: [{ ...place, to: path }] } : over ? { over: path } : { same: path };
  return [{ ...piece, said }];
}

const TOP = /^(?:(?:into|in|to|at|on) )?(?:the )?top level$/;
const INTO = /^(?:into|in|to) (?!front of )(.+)$/;
const BESIDE = /^(after|before) (.+)$/;
const isInto = (part: string): boolean => TOP.test(part) || INTO.test(part);
/** Whether a part of a line says where a box goes. */
const isPlace = (part: string): boolean =>
  part === "first" || part === "last" || BESIDE.test(part) || isInto(part);

/** Where a box goes, and what else the line says. */
interface Spot {
  readonly spot: { readonly into?: string; readonly place?: Where };
  readonly others: readonly string[];
}
/** The box that the address of a new one names, or the one that a box is in by now. */
interface Known {
  readonly into?: string | undefined;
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
  const where = target ? `in ${short(tree, target)}` : "at the top level";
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
  if (typeof found === "object" || fitting(tree, address).length > 0) {
    return found;
  }
  // The right name in the wrong place, or a name that is nearly right.
  const name = nameIn(address);
  const all = entries(tree).map((entry) => ({ entry, far: distance(entry.box.name, name) }));
  const [first, second] = all.sort((a, b) => a.far - b.far);
  const isNear = first && first.far <= Math.max(1, Math.floor(name.length / 3));
  return !isNear || second?.far === first.far
    ? found
    : `${found}, did you mean "${short(tree, first.entry.path)}"?`;
}
function look(tree: Tree, address: string): Entry {
  const found = meant(tree, bare(address));
  if (typeof found === "string") {
    throw new Refused(found);
  }
  return found;
}
