// For tests only: boxes and arrows as a picture in text. So whoever reads a test sees what it says. And how the two
// lie to each other.
import { end, holds, isDeepIn, type Point, type Rect } from "#board/rect";
import { type Path, piecesOf } from "#board/route";

/** Up, right, down and left, and the head of an arrow that goes there. */
const WAYS = [
  [0, -1, "^"],
  [1, 0, ">"],
  [0, 1, "v"],
  [-1, 0, "<"],
] as const;
/** By where a line goes on from there: 1 is up, 2 is right, 4 is down, and 8 is left. */
const LINES = " │─└││┌├─┘─┴┐┤┬┼";

/** One sign is so many pixels wide and high. A later box lies on the earlier ones, and an arrow on all of them. */
export function sketch(
  boxes: readonly (readonly [sign: string, box: Rect])[],
  paths: readonly Path[],
  [wide, high]: Point,
): string {
  const [lines, heads] = [new Map<string, number>(), new Map<string, string>()];
  const put = (at: Point, k: number): void => {
    lines.set(`${at}`, (lines.get(`${at}`) ?? 0) | (1 << k));
  };
  for (const path of paths) {
    for (const k of piecesOf(path).keys()) {
      const [from, to] = [path[k], path[k + 1]] as [Point, Point];
      const way = WAYS.findIndex(
        ([x, y]) => x === Math.sign(to[0] - from[0]) && y === Math.sign(to[1] - from[1]),
      );
      const [right, down, head] = WAYS[way] ?? WAYS[0];
      // It begins and ends right beside its boxes, and not on them.
      const isLast = k === path.length - 2;
      const signAt = ([x, y]: Point, by: number): Point => [
        Math.floor((x + right * by) / wide),
        Math.floor((y + down * by) / high),
      ];
      const goal = signAt(to, isLast ? -1 : 0);
      let at = signAt(from, k === 0 ? 1 : 0);
      while (`${at}` !== `${goal}`) {
        put(at, way);
        at = [at[0] + right, at[1] + down];
        put(at, (way + 2) % 4);
      }
      if (isLast) {
        heads.set(`${at}`, head);
      }
    }
  }
  const spots = [...lines.keys(), ...heads.keys()].map((one) => one.split(",").map(Number));
  const rects = boxes.map(([, box]) => box);
  const [left, top] = [
    Math.min(...spots.map(([x = 0]) => x), ...rects.map(({ x }) => Math.floor(x / wide))),
    Math.min(...spots.map(([, y = 0]) => y), ...rects.map(({ y }) => Math.floor(y / high))),
  ];
  const [right, bottom] = [
    Math.max(
      ...spots.map(([x = 0]) => x + 1),
      ...rects.map((box) => Math.ceil(end(box, 0) / wide)),
    ),
    Math.max(
      ...spots.map(([, y = 0]) => y + 1),
      ...rects.map((box) => Math.ceil(end(box, 1) / high)),
    ),
  ];
  const signAt = (x: number, y: number): string => {
    const line = heads.get(`${x},${y}`) ?? LINES[lines.get(`${x},${y}`) ?? 0] ?? " ";
    const middle: Point = [(x + 0.5) * wide, (y + 0.5) * high];
    const [box = " "] = boxes.filter((one) => holds(one[1], middle)).at(-1) ?? [];
    return line === " " ? box : line;
  };
  const rows = Array.from({ length: bottom - top }, (_row, y) =>
    Array.from({ length: right - left }, (_sign, x) => signAt(left + x, top + y))
      .join("")
      .trimEnd(),
  );
  return `\n${rows.join("\n")}\n`;
}

/** Whether a piece of an arrow goes through this box, and not only along its edge. */
export const cuts = (piece: Rect, box: Rect): boolean =>
  piece.x < end(box, 0) - 1 &&
  end(piece, 0) > box.x + 1 &&
  piece.y < end(box, 1) - 1 &&
  end(piece, 1) > box.y + 1;
export const isThrough = (path: Path, box: Rect): boolean =>
  piecesOf(path).some((piece) => cuts(piece, box));
export const isAtEdge = (box: Rect, [x, y]: Point): boolean =>
  holds(box, [x, y]) && !isDeepIn({ x, y, wide: 0, high: 0 }, box, [0, 0]);
