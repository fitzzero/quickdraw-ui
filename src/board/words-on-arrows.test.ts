// Where the words of arrows stand. The hard case is the back end of the app: 23 arrows on one page.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { labelOf, linesOn } from "#board/labels";
import { layPage, pathOf, rectOf } from "#board/lay";
import { center, end, type Point, type Rect, start } from "#board/rect";
import { Dice } from "#board/robot";
import { type Path, piecesOf } from "#board/route";
import { routes } from "#board/side-by-side";
import { placeWords, type Speaker } from "#board/words-on-arrows";
import { readText } from "#bones/text";

const rect = (x: number, y: number, wide: number, high: number): Rect => ({ x, y, wide, high });
const wideOf = (words: string): number =>
  widths(words, { font: "Arial", size: 13, weight: 600, line: 18 });
/** How far they are apart. Below zero, one lies on the other. */
const gap = (one: Rect, two: Rect): number =>
  Math.max(one.x - end(two, 0), two.x - end(one, 0), one.y - end(two, 1), two.y - end(one, 1));

const { tree } = readText(readFileSync(new URL("app.txt", import.meta.url), "utf8"));
const { page, part } = layPage(tree, "Back end", MEANS);
const cells = page.cells.filter(({ at, isBare }) => part.isThere[at] && !isBare);
const arrows = tree.arrows.filter(({ from, to }) =>
  [from, to].every((path) => path.startsWith("Back end.")),
);
interface Seen {
  readonly speakers: readonly Speaker[];
  /** The names of all boxes. */
  readonly written: readonly Rect[];
}
/** The back end in pixels of the window at this zoom. One of its boxes can have moved by so much. */
function backEnd(zoom: number, moved = "", [right, down]: Point = [0, 0]): Seen {
  const letters = { ...MEANS.skin.words, ...MEANS.skin.names };
  const [boxes, written] = [new Map<string, Rect>(), new Array<Rect>()];
  for (const cell of cells) {
    const path = pathOf(page, cell.at);
    const [x, y] = path === moved ? [right, down] : [0, 0];
    const put = (one: Rect): Rect => ({ ...one, x: one.x + x, y: one.y + y });
    const lines = part.words[cell.at] ? MEANS.ruler.linesOf(part, cell.at) : [];
    const label = labelOf(part, cell, { letters, zoom, wideOf: widths });
    boxes.set(path, put(rectOf(part, cell.at)));
    written.push(...[...linesOn(part, cell, lines), ...(label ? [label.rect] : [])].map(put));
  }
  const own = { others: [...boxes.values()], pages: ["Back end"] };
  const paths = routes(
    arrows.map(({ from, to }) => ({
      ...{ ...own, from: boxes.get(from) as Rect, to: boxes.get(to) as Rect },
    })),
  );
  const nameOf = (path: string): string => path.split(".").at(-1) ?? "";
  return {
    speakers: arrows.map(({ from, to, does }, k) => ({
      ...{ does, name: `${nameOf(from)} -> ${nameOf(to)}` },
      path: (paths[k] ?? []).map(([x, y]) => [x * zoom, y * zoom]),
    })),
    written: written.map(({ x, y, wide, high }) =>
      rect(x * zoom, y * zoom, wide * zoom, high * zoom),
    ),
  };
}
/** The last pixels of an arrow. */
function headOf(path: Path): Rect {
  const [[fromX, fromY], [x, y]] = path.slice(-2) as [Point, Point];
  const [across, down] = [Math.sign(x - fromX) * 8, Math.sign(y - fromY) * 8];
  return across === 0
    ? rect(x - 8, Math.min(y, y - down), 16, 8)
    : rect(Math.min(x, x - across), y - 8, 8, 16);
}
/** Words at a piece of their arrow. */
type Place = readonly [words: Rect, piece: Rect];
/** All that somebody could think of: with their middle at any pixel of the arrow, on its line or beside it. */
const everyPlace = (path: Path, wide: number): readonly Place[] =>
  piecesOf(path).flatMap((piece) => {
    const isFlat = piece.high === 0;
    const [long, own] = isFlat ? [piece.wide, wide] : [piece.high, 16];
    const beside = [4, 11].map((off) => off + (isFlat ? 16 : wide) / 2);
    return Array.from({ length: Math.floor(long * 0.9) }, (_, k) => k - long * 0.45).flatMap(
      (along) => {
        // On its line, one still sees both of its ends.
        const isOnIt = Math.abs(along) + own / 2 + (isFlat ? 12 : 6) <= long / 2;
        return [...(isOnIt ? [0] : []), ...beside, ...beside.map((far) => -far)].map((far) => {
          const [x, y] = isFlat ? [along, far] : [far, along];
          const [left, top] = [center(piece, 0) + x - wide / 2, center(piece, 1) + y - 8];
          return [rect(left, top, wide, 16), piece] as const;
        });
      },
    );
  });
/** Whether words can stand there: not on any of these, and one still sees whose they are. */
function isGood([words, piece]: Place, taken: readonly Rect[], lines: readonly Rect[]): boolean {
  const way = piece.high === 0 ? 0 : 1;
  // Nearer to another line that runs the same way, they would be the words of that other arrow.
  const isNearer = (one: Rect): boolean =>
    (one.high === 0 ? 0 : 1) === way &&
    Math.min(end(one, way), end(words, way)) - Math.max(start(one, way), words[way ? "y" : "x"]) >
      4.01 &&
    Math.max(gap(one, words), 0) < Math.max(gap(piece, words), 0) - 0.01;
  return taken.every((one) => gap(one, words) > 1.99) && !lines.some(isNearer);
}

it("puts words in the middle of their line, or right beside it", () => {
  const wide = 40;
  const at = (path: Path, taken: readonly Rect[] = [], seen?: Rect): Rect | undefined =>
    placeWords([{ name: "A -> B", does: "does", path }], () => wide - 12, taken, seen)[0];
  const across: Path = [
    [0, 0],
    [200, 0],
  ];
  const middle = rect(80, -8, wide, 16);
  expect(at(across)).toEqual(middle);
  // Something stands there. So they go as far as they have to, with a bit of room between the two.
  expect(at(across, [rect(90, -5, 20, 10)])).toEqual(rect(42, -8, wide, 16));
  // The line is too short for them, so they stand above it, away from its head. And below it, where that is taken.
  const short: Path = [
    [0, 0],
    [50, 0],
  ];
  expect(at(short)).toEqual(rect(-7, -20, wide, 16));
  expect(at(short, [rect(-50, -40, 200, 30)])).toEqual(rect(-7, 4, wide, 16));
  // With no room anywhere, nothing comes back.
  expect(at(short, [rect(-50, -50, 200, 100)])).toBeUndefined();
  // The longest piece is the first one that they try.
  const down: Path = [
    [0, 0],
    [60, 0],
    [60, 300],
    [90, 300],
  ];
  expect(at(down)).toEqual(rect(40, 142, wide, 16));
  // They rather stay in what one sees of the whole board.
  expect(at(across, [], rect(100, -100, 300, 200))).toEqual(rect(100, -8, wide, 16));
  // Whoever does nothing has no words.
  expect(placeWords([{ name: "A -> B", does: "", path: across }], () => wide, [])).toEqual([
    undefined,
  ]);
});

it("never lets two arrows beside each other mix up their words", () => {
  const lineAt = (y: number): Path => [
    [0, y],
    [90, y],
  ];
  const speakers = [0, 14, 28].map((y, k) => ({
    ...{ name: `${k}`, does: "a few words", path: lineAt(y) },
  }));
  const places = placeWords(speakers, () => 78, []);
  // The one in the middle has no room of its own. Its words would lie nearer to one of the others.
  expect(places).toEqual([rect(-17, -20, 90, 16), undefined, rect(-17, 32, 90, 16)]);
});

it.each([
  [1.2, []],
  [0.93, []],
  [0.7, ["Live connection -> Ben's browser", "Tools for agents -> All services"]],
])("lets the words of a back end lie on nothing that one can read: at %f", (zoom, none) => {
  const { speakers, written } = backEnd(zoom);
  const places = placeWords(speakers, wideOf, written);
  const heads = speakers.map(({ path }) => headOf(path));
  for (const [k, { name, path, does }] of speakers.entries()) {
    const [words, wide] = [places[k], wideOf(does) + 12];
    const others = places.flatMap((one, n) => (one && n !== k ? [one] : []));
    const lines = speakers.flatMap((one, n) => (n === k ? [] : piecesOf(one.path)));
    const isFree = (place: Place): boolean =>
      isGood(place, [...written, ...heads, ...others], lines);
    if (words) {
      expect([words.wide, words.high]).toEqual([wide, 16]);
      const near = piecesOf(path).filter((piece) => gap(piece, words) < 11.01);
      expect(
        near.some((piece) => isFree([words, piece])),
        name,
      ).toBe(true);
    } else {
      // Whoever has none really has no room, wherever one looks.
      expect(everyPlace(path, wide).some(isFree), name).toBe(false);
    }
  }
  expect(speakers.filter((_, k) => !places[k]).map(({ name }) => name)).toEqual(none);
});

it("gives the same places for the same board, in whatever order somebody drew it", () => {
  const { speakers, written } = backEnd(0.7);
  const placesBy = (all: readonly Speaker[]): Record<string, Rect | undefined> => {
    const places = placeWords(all, wideOf, written);
    return Object.fromEntries(all.map(({ name }, k) => [name, places[k]]));
  };
  const [dice, first] = [new Dice(1), placesBy(speakers)];
  for (let k = 0; k < 20; k++) {
    expect(placesBy(dice.shuffle(speakers))).toEqual(first);
  }
});

it("leaves words where they are when a box moves a bit", () => {
  const before = backEnd(1);
  const places = placeWords(before.speakers, wideOf, before.written);
  const boxes = new Set(arrows.flatMap(({ from, to }) => [from, to]));
  let [all, jumps] = [0, 0];
  for (const box of boxes) {
    for (const by of [
      [3, 0],
      [-3, 0],
      [0, 3],
      [0, -3],
    ] as const) {
      const { speakers, written } = backEnd(1, box, by);
      for (const [k, now] of placeWords(speakers, wideOf, written).entries()) {
        const was = places[k];
        all++;
        jumps += was && now && Math.hypot(now.x - was.x, now.y - was.y) < 12 ? 0 : 1;
      }
    }
  }
  // Somewhere they have to: where two places are about as good. That's seldom.
  expect(jumps / all).toBeLessThan(0.01);
});
