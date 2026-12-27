// For tests only: boards as people leave them. Pages lie in rows that are more or less straight, and sentences stand
// anywhere between them.
import { arrange } from "#board/arrange";
import { widths } from "#board/fixture";
import { WORDS, type Written } from "#board/heading";
import { linesOf } from "#board/letters";
import type { Point, Rect } from "#board/rect";
import type { Dice } from "#board/robot";

export interface Board {
  readonly pages: readonly (Rect & { readonly name: string })[];
  readonly words: readonly Written[];
}
const LETTERS = { ...WORDS, font: "", weight: 600 };
/** A sentence with its upper left corner there. */
export function written(says: string, [x, y]: Point): Written {
  const lines = linesOf(says, (text) => widths(text, LETTERS), 680);
  const wide = Math.max(...lines.map((line) => line.wide));
  return {
    rect: { x, y, wide, high: lines.length * WORDS.line },
    ...{ lines, first: { wide: lines[0]?.wide ?? 0 } },
  };
}

const SAYS = [
  "1 The way in\nLanding, signing in, and what can go wrong",
  "Chats",
  "Ask before deleting?",
  "An app for my plants, so that none of them dries out while I'm away in the mountains, or when I just forget",
  "Later",
  "The back end, and one message on its way\nthrough it",
];
const NAMES = ["Landing", "Sign in required", "One chat phone", "Me", "Ada sends a message"];
const SIZES: readonly Point[] = [
  ...([[1280, 800] as const, [390, 844] as const, [390, 1300] as const] as const),
  ...([[300, 180] as const, [1500, 640] as const] as const),
];
export function anyBoard(dice: Dice): Board {
  const [high, across] = [dice.pick([1000, 1100, 1300]), dice.below(6) + 1];
  const pages = Array.from({ length: dice.below(16) }, (_, k) => {
    const [wide, tall] = dice.pick(SIZES);
    const [column, row] = [k % across, Math.floor(k / across)];
    const down = dice.pick([0, dice.from(0, 90)]);
    const at: Point = [column * 1500 + dice.from(0, 200), row * high + down];
    return { name: `${dice.pick(NAMES)} ${k}`, wide, high: tall, at };
  });
  const words = Array.from({ length: dice.below(9) }, (_, k) => {
    const near = pages.length > 0 && dice.next() < 0.7 ? dice.pick(pages) : undefined;
    // Mostly above a page or at the left of it, as headings are.
    const at: Point = near
      ? dice.pick<Point>([
          [near.at[0], near.at[1] - dice.from(70, 160)],
          [near.at[0] - dice.from(100, 700), near.at[1]],
          [near.at[0] + dice.from(0, near.wide), near.at[1] + near.high + dice.from(40, 90)],
        ])
      : [dice.from(-900, 9000), dice.from(-900, 5000)];
    return { name: `"${k}`, at, one: written(dice.pick(SAYS), at) };
  });
  // Nothing lies on anything else then, but for sentences on each other.
  const found = arrange(
    [...pages, ...words.map(({ name, one }) => ({ ...one.rect, name, isWords: true }))],
    new Map([...pages, ...words].map(({ name, at }) => [name, at])),
  );
  const cornerOf = (name: string): Pick<Rect, "x" | "y"> => {
    const [x, y] = found.get(name) as Point;
    return { x, y };
  };
  return {
    pages: pages.map(({ name, wide, high: tall }) => ({
      ...cornerOf(name),
      name,
      wide,
      high: tall,
    })),
    words: words.map(({ name, one }) => ({ ...one, rect: { ...one.rect, ...cornerOf(name) } })),
  };
}
