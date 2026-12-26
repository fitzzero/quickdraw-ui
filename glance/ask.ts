// Questions with one right answer each, made from the tree. One is only made where every
// sensible reading of every form gives the same answer.
import type { Reply } from "./judge";
import { Sheet } from "./sheet";
import { type Box, type Drawing, IN_BACK_END, ON_SCREEN, type Spot } from "./tree";

export const ASKS = [
  "inside",
  "twins",
  "next",
  "count",
  "ends",
  "starts",
  "between",
  "size",
  "grows",
  "kind",
  "words",
  "many",
  "state",
  "scrolls",
  "over",
  "again",
  "space",
] as const;
export type Ask = (typeof ASKS)[number];

export interface Question {
  readonly ask: Ask;
  readonly text: string;
  /** What has to be in the answer: whole addresses of boxes, or words and numbers. */
  readonly key: readonly string[];
  readonly reply: Reply;
  /** The boxes that a form has to show, or nobody could answer from it. */
  readonly needs: readonly string[];
  /** Every name in the drawing. */
  readonly names: readonly string[];
}

type Made = Omit<Question, "ask" | "names">;
type Maker = (spot: Spot, sheet: Sheet) => Made[];

const made = (
  text: string,
  key: readonly string[],
  reply: Reply,
  needs: readonly string[],
): Made => ({ text, key, reply, needs });

const paths = (list: readonly Spot[]): string[] => list.map(({ path }) => path);
const areTwins = (list: readonly Spot[]): boolean =>
  new Set(list.map(({ box }) => box.name)).size < list.length;

/** A box that is always there and stands where its neighbors put it. */
const isPlain = ({ state, over, at, near }: Box): boolean =>
  state === undefined && over === undefined && at === undefined && near === undefined;

const inside: Maker = (spot, sheet) => {
  const { box, path, parent } = spot;
  if (!parent || !sheet.alone(spot) || box.over !== undefined || parent.box.over !== undefined) {
    return [];
  }
  return [made(`Which box is ${box.name} directly inside of?`, [parent.path], "names", [path])];
};

const twins: Maker = ({ box }, sheet) => {
  const pair = sheet.all.filter((one) => one.box.name.toLowerCase() === box.name.toLowerCase());
  const [a, b] = pair.map(({ parent }) => parent);
  if (pair.length !== 2 || pair[0]?.box !== box || !a || !b || a.box.name === b.box.name) {
    return [];
  }
  if ([...pair, a, b].some((one) => one.box.over !== undefined)) {
    return [];
  }
  const text = `Two boxes are called ${box.name}. Which boxes are they directly inside of? Name both.`;
  return [made(text, [a.path, b.path], "names", paths(pair))];
};

const next: Maker = (spot, sheet) => {
  const { box, parent, list, index } = spot;
  const after = list[index + 1];
  if (!parent || !after || !sheet.alone(spot) || !isPlain(box) || !isPlain(after) || box.many) {
    return [];
  }
  if (sheet.lifted(spot).length > 0) {
    return [];
  }
  const path = `${parent.path}.${after.name}`;
  // Without "in the layout" some follow the arrows of a back end.
  const text =
    `Which box comes directly after ${box.name} in the layout, and does it stand to the right ` +
    "of it or below it? Answer like: Name, right";
  return [made(text, [path, parent.box.row ? "right" : "below"], "place", [spot.path, path])];
};

const count: Maker = (spot, sheet) => {
  const kids = sheet.flow(spot);
  const clear = kids.every(({ box }) => isPlain(box) && !box.many);
  if (kids.length < 2 || !clear || !sheet.alone(spot)) {
    return [];
  }
  if (spot.box.over !== undefined || sheet.lifted(spot).length > 0) {
    return [];
  }
  const text = `Count the boxes directly inside ${spot.box.name}. What is the number?`;
  return [made(text, [String(kids.length)], "number", [spot.path, ...paths(kids)])];
};

const ends: Maker = (spot, sheet) => {
  const arrows = sheet.drawing.arrows.filter(({ from }) => from === spot.path);
  const key = sheet.after(spot);
  if (arrows.length === 0 || !sheet.alone(spot) || areTwins(key)) {
    return [];
  }
  const text =
    arrows.length === 1
      ? `An arrow starts at ${spot.box.name}. At which box does it end?`
      : `Arrows start at ${spot.box.name}. At which boxes do they end? Name all.`;
  return [made(text, paths(key), "names", [spot.path, ...paths(key)])];
};

const starts: Maker = (spot, sheet) => {
  const key = sheet.before(spot);
  if (key.length < 2 || !sheet.alone(spot) || areTwins(key)) {
    return [];
  }
  const text = `Which boxes have an arrow that ends at ${spot.box.name}? Name all.`;
  return [made(text, paths(key), "names", [spot.path, ...paths(key)])];
};

const between: Maker = (spot, sheet) => {
  if (!sheet.alone(spot)) {
    return [];
  }
  const first = sheet.after(spot);
  return sheet.all
    .filter((end) => end !== spot && sheet.alone(end) && !first.includes(end))
    .flatMap((end) => {
      const last = sheet.before(end);
      // Two boxes with one name must not look like a second way.
      const names = new Set(last.map(({ box }) => box.name));
      const [middle, ...more] = first.filter(({ box }) => names.has(box.name));
      if (!middle || more.length > 0 || !last.includes(middle)) {
        return [];
      }
      const text =
        `Following the arrows, one gets from ${spot.box.name} to ${end.box.name} through ` +
        "exactly one other box. Through which one?";
      return [made(text, [middle.path], "names", [spot.path, middle.path, end.path])];
    });
};

const size: Maker = (spot, sheet) => {
  const { name, w, h, thick, same } = spot.box;
  if ((w === undefined) === (h === undefined) || thick !== undefined || same !== undefined) {
    return [];
  }
  const text =
    `One measure is given for ${name}. Is it the horizontal or the vertical one, and how much? ` +
    "Answer like: horizontal, 50";
  const key = [w === undefined ? "vertical" : "horizontal", String(w ?? h)];
  return sheet.alone(spot) ? [made(text, key, "size", [spot.path])] : [];
};

/** Whether a box gets bigger this way when its screen does. */
function growsWith({ box, parent }: Spot, way: "w" | "h"): boolean {
  if (!parent) {
    return box.kind === "screen";
  }
  if (box.over !== undefined || !growsWith(parent, way)) {
    return false;
  }
  if ((way === "w") === (parent.box.row === true)) {
    return box.rest === true && !parent.box.scrolls;
  }
  return box[way] === undefined && box.at === undefined;
}

const grows: Maker = (spot, sheet) => {
  const way = spot.box.row ? "w" : "h";
  const kids = sheet.flow(spot);
  const [key, ...more] = kids.filter(({ box }) => box.rest);
  if (kids.length < 2 || !key || more.length > 0 || spot.box.scrolls || !growsWith(spot, way)) {
    return [];
  }
  const screen = sheet.outermost(spot);
  // A part used again may grow because its original does, and a cover because it covers.
  const unclear =
    kids.some(({ box }) => !box.rest && box.same !== undefined && sheet.at(box.same).box.rest) ||
    sheet.lifted(spot).some(({ box }) => box[way] === undefined && !box.at && !box.near);
  if (unclear || !sheet.alone(spot) || !sheet.alone(screen)) {
    return [];
  }
  const bigger = way === "w" ? "wider" : "taller";
  const [who, where] =
    screen === spot ? [screen.box.name, "it"] : [`The screen ${screen.box.name}`, spot.box.name];
  const text =
    `${who} gets 100 ${bigger}. Which one of the boxes directly inside ${where} gets ${bigger} ` +
    "with it?";
  return [made(text, [key.path], "names", [spot.path, key.path])];
};

export const CHOICES = {
  screen: [
    "a heading",
    "other words to read",
    "an image",
    "something to press",
    "a way to another place",
    "something to type into",
    "something to turn on and off",
  ],
  backEnd: [
    "a program that answers requests",
    "a place that keeps data",
    "a place that keeps documents and pictures",
    "a line where things wait their turn",
    "work that runs in the background",
    "something that belongs to somebody else",
  ],
} as const;

const kind: Maker = (spot, sheet) => {
  const known = spot.box.kind ?? "";
  const isBackEnd = IN_BACK_END.some((one) => one === known);
  const kinds: readonly string[] = isBackEnd ? IN_BACK_END : ON_SCREEN;
  const choices = isBackEnd ? CHOICES.backEnd : CHOICES.screen;
  const right = choices[kinds.indexOf(known)];
  if (right === undefined || !sheet.alone(spot)) {
    return [];
  }
  const letters = [..."abcdefg"];
  const list = choices.map((choice, index) => `${letters[index]}) ${choice}`).join(", ");
  const text = `What is ${spot.box.name}? ${list}. Answer with the letter.`;
  return [made(text, [letters[kinds.indexOf(known)] ?? "", right], "choice", [spot.path])];
};

const words: Maker = (spot, sheet) => {
  const { name, words: said } = spot.box;
  if (said === undefined || said === name || !sheet.alone(spot)) {
    return [];
  }
  return [made(`Which words does the screen show on ${name}?`, [said], "words", [spot.path])];
};

/** Which boxes inside have a fact, where some have it and some don't. */
function some(spot: Spot, sheet: Sheet, has: (box: Box) => boolean): string[] {
  const kids = sheet.flow(spot);
  const key = kids.filter(({ box }) => has(box));
  // A part used again may have the fact because its original does.
  const unclear =
    sheet.lifted(spot).some(({ box }) => has(box)) ||
    kids.some(({ box }) => !has(box) && box.same !== undefined && has(sheet.at(box.same).box));
  return unclear || key.length === kids.length || !sheet.alone(spot) ? [] : paths(key);
}

const many: Maker = (spot, sheet) => {
  const key = some(spot, sheet, (box) => box.many === true);
  const text =
    `Which of the boxes directly inside ${spot.box.name} stand for any number of their kind? ` +
    "Name all.";
  return key.length === 0 ? [] : [made(text, key, "names", key)];
};

const scrolls: Maker = (spot, sheet) => {
  const key = some(spot, sheet, (box) => box.scrolls === true);
  const text =
    `Which of the boxes directly inside ${spot.box.name} can hold more than fits into them, ` +
    "so that their content moves? Name all.";
  return key.length === 0 ? [] : [made(text, key, "names", key)];
};

const state: Maker = (spot, sheet) => {
  const kids = sheet.flow(spot);
  const states = new Set(kids.flatMap(({ box }) => (box.state === undefined ? [] : [box.state])));
  // Something on top is there too, and nobody can say whether it counts.
  if (kids.length < 2 || !sheet.alone(spot) || sheet.lifted(spot).length > 0) {
    return [];
  }
  return [...states].flatMap((one) => {
    const inOne = paths(kids.filter(({ box }) => box.state === one));
    const always = paths(kids.filter(({ box }) => (box.state ?? one) === one));
    const start = `Which boxes directly inside ${spot.box.name} can be seen in the case called "${one}"`;
    return [
      made(`${start} and in no other case? Name all.`, inOne, "names", inOne),
      made(`${start}? Name all, also those that can always be seen.`, always, "names", always),
    ];
  });
};

const over: Maker = (spot, sheet) => {
  const { box, path } = spot;
  // What lies in front of a third box covers that one too.
  const front = (box.near ?? []).some(({ side }) => side === "in front of");
  if (box.over === undefined || front || !sheet.alone(spot)) {
    return [];
  }
  const under = sheet.at(box.over);
  const text = `The drawing names the box that ${box.name} covers. Which one is it?`;
  return sheet.alone(under) ? [made(text, [under.path], "names", [path])] : [];
};

/** Every screen a box shows on: its own, and those that use it or a part around it again. */
function screensOf(path: string, sheet: Sheet): string[] {
  const users = sheet.all.filter(
    ({ box }) => box.same === path || (box.same !== undefined && path.startsWith(`${box.same}.`)),
  );
  const own = path.split(".")[0] ?? path;
  return [...new Set([own, ...users.flatMap((user) => screensOf(user.path, sheet))])];
}

const again: Maker = (spot, sheet) => {
  const { box, path } = spot;
  const screen = sheet.outermost(spot);
  const named = sheet.all.filter(
    (one) => one.box.name === box.name && sheet.outermost(one) === screen,
  );
  if (!sheet.all.some((one) => one.box.same === path) || named.length > 1) {
    return [];
  }
  const key = screensOf(path, sheet);
  const text =
    `The ${box.name} of ${screen.box.name} gets one more link. On which screens will it show? ` +
    "Name all.";
  return key.length < 2 ? [] : [made(text, key, "names", [path])];
};

/** Which box or screen is farther away than another one, where no third one is too. */
function farther({ box, path }: Spot, sheet: Sheet): Made[] {
  const placedBy = (to: string): number =>
    sheet.all.filter((one) => one.box.near?.some((near) => near.to === to)).length;
  return (box.over === undefined ? (box.near ?? []) : [])
    .filter(({ side, to }) => side === "behind" && placedBy(to) === 1 && placedBy(path) === 0)
    .map(({ to }) => sheet.at(to))
    .filter((to) => sheet.alone(to))
    .map((to) =>
      made(`Which box or screen is farther away than ${to.box.name}?`, [path], "names", [path]),
    );
}

const space: Maker = (spot, sheet) => {
  const { box, path } = spot;
  if (!sheet.alone(spot)) {
    return [];
  }
  const turned = sheet.all.filter((one) => one.box.turned !== undefined);
  const facing =
    "One box or screen doesn't face straight ahead. Which one, and to which side does it face? " +
    "Answer like: Name, right";
  const deep = `How much does ${box.name} measure from its front to its back? Answer with the number.`;
  const side = (box.turned ?? 0) > 0 ? "left" : "right";
  return [
    ...farther(spot, sheet),
    ...(box.turned !== undefined && turned.length === 1
      ? [made(facing, [path, side], "place", [path])]
      : []),
    ...(box.thick === undefined ? [] : [made(deep, [String(box.thick)], "number", [path])]),
  ];
};

const MAKERS: Record<Ask, Maker> = {
  inside,
  twins,
  next,
  count,
  ends,
  starts,
  between,
  size,
  grows,
  kind,
  words,
  many,
  state,
  scrolls,
  over,
  again,
  space,
};

/** Every question that can be asked about a drawing. */
export function questions(drawing: Drawing): Question[] {
  const sheet = new Sheet(drawing);
  return ASKS.flatMap((ask) =>
    sheet.all.flatMap((spot) =>
      MAKERS[ask](spot, sheet).map((question) => ({ ask, ...question, names: sheet.names })),
    ),
  );
}
