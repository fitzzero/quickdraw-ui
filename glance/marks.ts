// Marks: the name comes first, everything about a box is on its own line, and the arrows
// stand at the end.
import {
  type Arrow,
  type Box,
  type Drawing,
  type Facts,
  KINDS,
  settle,
  short,
  spots,
} from "./tree";
import {
  bare,
  checkName,
  closeTo,
  head,
  isKind,
  lines,
  naming,
  onLine,
  places,
  quote,
  readShared,
  SHARED,
  type Shorten,
  sizes,
  split,
  take,
  unknown,
} from "./words";

/** The whole wording on one page. */
export const PAGE = `One line is one box.
 1 box       Name: fact, fact. The name comes first, then the facts in any order
 2 inside    lines indented below a box are inside it. In an address a dot says so: Home.Sidebar
 3 screen    Home: screen, 1280 x 800
 4 row       what is inside goes from left to right. Without it, from top to bottom
 5 kind      title, text, picture, button, link, field, switch, 3D model,
             service, database, files, queue, job, external
 6 words     Save: button "Save changes" is what the screen says. "Save": button has it as its name too
 7 size      280 wide, 64 high, 12 thick (a solid slab). Without a size a box is as big as what is inside,
             and across it fills the box around it. rest: all the room the others leave
 8 many      one is drawn, any number can be there
 9 state     only in empty: there only in the state "empty" of the box around it
10 scrolls   it can hold more than fits
11 over      over Home: lies on Home and takes no room. It covers all of it, unless it has a size or a place
12 place     middle, left, right, top, bottom, top left: it sits there, only as big as what is inside.
             turned 30 left. 400 behind Home, in front of Home, right of Home, left of Home, above Home,
             below Home
13 same as   same as Home.Sidebar: the same part once more
14 arrow     at the end, one a line. Save -> Confirm: opens. What stands behind the colon is free
A name has no . : , or quotes in it and is used once among neighbors. Where it fits two boxes, use the address.
If one of the two is inside the other, the name alone means the outer one.
In an arrow and in an address a name stands without quotes.
`;

const FLAGS = new Map<string, Facts>([
  ["row", { row: true }],
  ["rest", { rest: true }],
  ["many", { many: true }],
]);

/** Facts that name something: a box or a state. */
const NAMING = new Map<string, "over" | "same" | "state">([
  ["over", "over"],
  ["same as", "same"],
  ["only in", "state"],
]);

/** One example of every fact the reader knows. */
export const KNOWN = [
  ...KINDS,
  ...SHARED,
  ...FLAGS.keys(),
  "over Home",
  "same as Home.Sidebar",
  "only in empty",
];

/** What a line says about a box behind its name, always in the same order. */
export function facts(box: Facts & { name?: string }, shorten: Shorten, whole = shorten): string[] {
  const words = box.words === undefined || box.words === box.name ? [] : [quote(box.words)];
  const kind = [...(box.kind === undefined ? [] : [box.kind]), ...words].join(" ");
  return [
    ...(box.same === undefined ? [] : [`same as ${whole(box.same)}`]),
    ...(kind === "" ? [] : [kind]),
    ...sizes(box),
    ...(box.row ? ["row"] : []),
    ...(box.rest ? ["rest"] : []),
    ...(box.many ? ["many"] : []),
    ...(box.scrolls ? ["scrolls"] : []),
    ...(box.over === undefined ? [] : [`over ${shorten(box.over)}`]),
    ...places(box, shorten),
    ...(box.state === undefined ? [] : [`only in ${box.state}`]),
  ];
}

export function write(drawing: Drawing): string {
  const all = spots(drawing);
  const shorten: Shorten = (path) => short(all, path);
  const out: string[] = [];
  for (const { box, path, parent } of all) {
    if (box.kind === "screen" && !parent && out.length > 0) {
      out.push("");
    }
    const about = facts(box, shorten, (part) => short(all, part, true)).join(", ");
    const line = about === "" ? naming(box) : `${naming(box)}: ${about}`;
    out.push("  ".repeat(path.split(".").length - 1) + line);
  }
  const arrows = drawing.arrows.map(({ from, to, does }) => {
    const ends = `${shorten(from)} -> ${shorten(to)}`;
    return does === "" ? ends : `${ends}: ${does}`;
  });
  return [...out, ...(arrows.length > 0 ? ["", ...arrows] : []), ""].join("\n");
}

/** Reads one fact. */
export function readFact(text: string): Facts {
  const shared = FLAGS.get(text) ?? readShared(text);
  if (shared) {
    return shared;
  }
  const words = /^"([^"]*)"$/.exec(text)?.[1];
  if (words !== undefined) {
    return { words };
  }
  const [, kind, said] = /^(3D model|[a-z]+)(?: "([^"]*)")?$/.exec(text) ?? [];
  if (kind !== undefined && isKind(kind)) {
    return said === undefined ? { kind } : { kind, words: said };
  }
  const [, word, name] = /^(over|same as|only in) (.+)$/.exec(text) ?? [];
  const key = NAMING.get(word ?? "");
  if (key === undefined || name === undefined) {
    throw unknown(text, KNOWN);
  }
  if (key === "state") {
    checkName(bare(name));
  }
  return { [key]: bare(name) };
}

/** An arrow, or nothing when the line is a box. */
export function readArrow(text: string): Arrow | undefined {
  const [ends, does] = head(text);
  const arrow = /^((?:[^"]|"[^"]*")+?) *-> *(.+)$/.exec(ends);
  return arrow ? { from: bare(arrow[1] ?? ""), to: bare(arrow[2] ?? ""), does } : undefined;
}

function readBox(text: string): Box {
  const [first, about] = head(text);
  const words = /^"([^"]*)"$/.exec(first)?.[1];
  const box: Box = words === undefined ? { name: first } : { name: words, words };
  checkName(box.name, words);
  for (const fact of split(about)) {
    take(box, readFact(fact), fact);
  }
  return box;
}

export function read(text: string): Drawing {
  const drawing: Drawing = { title: "", boxes: [], arrows: [] };
  const where = new Map<Box | Arrow, number>();
  const open: { depth: number; box: Box }[] = [];
  for (const { line, depth, text: said } of lines(text)) {
    onLine(line, () => {
      const arrow = readArrow(said);
      if (arrow) {
        drawing.arrows.push(arrow);
        where.set(arrow, line);
        return;
      }
      closeTo(open, depth);
      const box = readBox(said);
      const around = open.at(-1)?.box;
      (around ? (around.kids ??= []) : drawing.boxes).push(box);
      open.push({ depth, box });
      where.set(box, line);
    });
  }
  return settle(drawing, where);
}
