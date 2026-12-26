// Small changes: five verbs, one shape, `verb address: what`. They are orders to the tool and
// never stand in a drawing.
import { readArrow } from "./marks";
import {
  type Box,
  type Drawing,
  type Facts,
  find,
  keeping,
  settle,
  type Spot,
  spots,
  Wrong,
} from "./tree";
import { bare, checkName, head, onLine, split, take, unknown } from "./words";

/** How to write them, for somebody who sees them for the first time. */
export const PAGE = `add Toolbar.Print: button "Print", after Save     or: first, last, before Save. Without it: last
set Toolbar.Save: 120 wide, not many              changes only what it names. "not" takes a fact away
move Stats: into Header, first                    or: after Save. Two neighbors swap places that way
rename Explorer: Files                            everything that points to it follows
remove Stats                                      with everything inside
add Save -> Confirm: opens
remove Save -> Confirm
`;

const VERBS = ["add", "set", "move", "rename", "remove"] as const;
type ReadFact = (text: string) => Facts;

const PLACE = /^(?:first|last|(?:after|before|into) .+)$/;

/** A box among its neighbors. A change may name it with its whole address. */
function neighbor(list: readonly Box[], address: string): number {
  const name = bare(address).split(".").at(-1);
  const index = list.findIndex((box) => box.name === name);
  if (index < 0) {
    throw new Error(`"${address}" isn't there`);
  }
  return index;
}

/** Puts a box where the words say. Without any it comes last, before what lies on top. */
function put(list: Box[], box: Box, places: readonly string[]): void {
  const lifted = list.findIndex(({ over }) => over !== undefined);
  let index = lifted < 0 ? list.length : lifted;
  for (const place of places) {
    const [, side, name = ""] = /^(after|before) (.+)$/.exec(place) ?? [];
    if (place === "first") {
      index = 0;
    } else if (side !== undefined) {
      index = neighbor(list, name) + (side === "after" ? 1 : 0);
    }
  }
  list.splice(index, 0, box);
}

const kidsOf = (all: readonly Spot[], address: string): Box[] =>
  (find(all, bare(address)).box.kids ??= []);

function add(
  drawing: Drawing,
  address: string,
  parts: readonly string[],
  readFact: ReadFact,
): void {
  const names = bare(address).split(".");
  const name = bare(names.pop() ?? "");
  const list = names.length === 0 ? drawing.boxes : kidsOf(spots(drawing), names.join("."));
  const box: Box = { name };
  checkName(name);
  for (const fact of parts.filter((part) => !PLACE.test(part))) {
    take(box, readFact(fact), fact);
  }
  put(
    list,
    box,
    parts.filter((part) => PLACE.test(part)),
  );
}

function set(
  drawing: Drawing,
  address: string,
  parts: readonly string[],
  readFact: ReadFact,
): void {
  const { box } = find(spots(drawing), address);
  for (const part of parts) {
    const off = part.startsWith("not ");
    const said = off ? part.slice("not ".length) : part;
    const fact = readFact(said);
    const keys = Object.keys(fact) as (keyof Facts)[];
    if (!off) {
      Object.assign(box, fact);
    } else if (keys.every((key) => JSON.stringify(box[key]) === JSON.stringify(fact[key]))) {
      for (const key of keys) {
        delete box[key];
      }
    } else {
      throw new Error(`${address} isn't "${said}"`);
    }
  }
}

function move(drawing: Drawing, address: string, parts: readonly string[]): void {
  const all = spots(drawing);
  const { box, list } = find(all, address);
  const wrong = parts.find((part) => !PLACE.test(part));
  if (wrong !== undefined) {
    throw unknown(wrong, ["first", "last", "after Save", "before Save", "into Header"]);
  }
  const into = parts.find((part) => part.startsWith("into "))?.slice("into ".length);
  const target = into === undefined ? list : kidsOf(all, into);
  keeping(drawing, () => {
    list.splice(list.indexOf(box), 1);
    put(target, box, parts);
  });
}

/** Does one small change to a drawing. */
function act(drawing: Drawing, text: string, readFact: ReadFact): void {
  const [, verb = "", rest = ""] = /^([a-z]+) (.+)$/.exec(text) ?? [];
  if (!VERBS.some((one) => one === verb)) {
    throw unknown(text.split(" ")[0] ?? "", VERBS);
  }
  const arrow = readArrow(rest);
  if (arrow) {
    const [from, to] = [arrow.from, arrow.to].map((end) => find(spots(drawing), end).path);
    const index = drawing.arrows.findIndex((one) => one.from === from && one.to === to);
    if (verb === "add") {
      drawing.arrows.push(arrow);
    } else if (verb === "remove" && index >= 0) {
      drawing.arrows.splice(index, 1);
    } else {
      throw new Error(`there is no arrow ${arrow.from} -> ${arrow.to}`);
    }
    return;
  }
  const [before, what] = head(rest);
  const address = bare(before);
  if (verb === "add") {
    add(drawing, address, split(what), readFact);
  } else if (verb === "set") {
    set(drawing, address, split(what), readFact);
  } else if (verb === "move") {
    move(drawing, address, split(what));
  } else {
    const { box, list } = find(spots(drawing), address);
    keeping(drawing, () => {
      if (verb === "rename") {
        checkName(bare(what));
        box.name = bare(what);
      } else {
        list.splice(list.indexOf(box), 1);
      }
    });
  }
}

/**
 * Does small changes to a drawing, one a line, and gives back the new one. A line that can't
 * be done changes nothing and is in `wrong`.
 */
export function apply(
  drawing: Drawing,
  text: string,
  readFact: ReadFact,
): { drawing: Drawing; wrong: Wrong[] } {
  const wrong: Wrong[] = [];
  let now = structuredClone(drawing);
  for (const [index, row] of text.split("\n").entries()) {
    // Somebody who gets a list with numbers often answers with one.
    const line = row.trim().replace(/^(?:[-*]|\d+[.):]) +/, "");
    if (line === "") {
      continue;
    }
    const next = structuredClone(now);
    try {
      onLine(index + 1, () => {
        act(next, line, readFact);
      });
      const things = [...spots(next).map(({ box }) => box), ...next.arrows];
      now = settle(next, new Map(things.map((thing) => [thing, index + 1])));
    } catch (error) {
      if (!(error instanceof Wrong)) {
        throw error;
      }
      wrong.push(error);
    }
  }
  return { drawing: now, wrong };
}
