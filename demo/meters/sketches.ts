// What this page draws by itself: how full a barrel is, the rain of a day, and a bit of light behind the page. It takes its
// colors from the look, so it fits each of them.
import type { Color, Paper } from "@fitzzero/quickdraw-ui/skin";
import { faded, type Point, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";

const WATER = 0x3f8fd8ff;
export const percent = (part: number): string => `${Math.round(part * 100)} %`;

/** A line with round ends, as long as the barrel is full. As long as that stays the same, nobody draws it again. */
export const meter = (part: number): Sketch =>
  sketch(
    `${percent(part)} full`,
    (pen, { wide, high, paper }) => {
      const [from, y] = [high / 2, high / 2];
      const upTo = (much: number): Point => [from + (wide - high) * much, y];
      pen.beam([from, y], upTo(1), { ink: faded(paper.ink, 0.14), thick: high });
      pen.beam([from, y], upTo(part), { ink: WATER, thick: high });
    },
    { key: part },
  );

/** The rain of each hour. `at` is the hour that somebody points at. */
export const chart = (
  rain: readonly number[],
  at: number | undefined,
  onPoint: (hour: number | undefined) => void,
): Sketch => {
  const most = Math.max(...rain);
  const says = `Rain of the last ${rain.length} hours, at most ${most.toFixed(1)} mm in one of them`;
  let across = 1;
  return sketch(
    says,
    (pen, { wide, high, paper }) => {
      const [top, base] = [8, high - 1];
      across = wide / (rain.length - 1);
      const points = rain.map(
        (much, k): Point => [k * across, base - (base - top) * (much / most)],
      );
      const lower = points.map(([x]): Point => [x, base]);
      pen.sheet(points, lower, { ink: faded(WATER, 0.45), until: faded(WATER, 0.05) });
      pen.line(points, { ink: WATER, thick: 2 });
      pen.beam([0, base], [wide, base], { ink: faded(paper.ink, 0.25) });
      const [x, y] = points[at ?? -1] ?? [];
      if (x !== undefined && y !== undefined) {
        pen.beam([x, 0], [x, base], { ink: faded(paper.ink, 0.5) });
        pen.beam([x, y], [x, y], { ink: paper.ground, thick: 11 });
        pen.beam([x, y], [x, y], { ink: WATER, thick: 7 });
      }
    },
    { onPoint: (point) => onPoint(point && Math.round(point[0] / across)) },
  );
};

const isDark = ({ ground }: Paper): boolean => (ground >>> 24) + ((ground >>> 16) & 255) < 256;
/** Two soft lights far behind the page. Only a dark one shows them: on paper, nothing shines. */
export const sky = (wet: number): Sketch =>
  sketch(
    "",
    (pen, { wide, high, paper }) => {
      const light = (x: number, y: number, ink: Color): void =>
        pen.beam([x, y], [x, y], { ink, thick: 0, glow: high * 0.55, shine: 0.12 + 0.2 * wet });
      if (isDark(paper)) {
        light(wide * 0.1, high * 0.2, 0x3f8fd8ff);
        light(wide * 0.95, high * 0.75, 0x8a5bd0ff);
      }
    },
    { key: wet },
  );
