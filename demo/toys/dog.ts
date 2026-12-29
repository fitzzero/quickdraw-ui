// A dog of sticks and balls. All of its parts stand in space, and here they come onto the page: from the back to the front, so the
// near ones lie on the others. Light falls on each of them from the upper left, and so all of them throw their shadow to the right.
import { type Color, isDark } from "@fitzzero/quickdraw-ui/skin";
import { faded, type Pencil, type Point, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";

/** To the right, up from the floor, and toward somebody who looks at it. */
type Spot = readonly [x: number, y: number, z: number];
interface Stick {
  readonly from: Spot;
  /** Without it, that's a ball. */
  readonly to?: Spot;
  readonly thick: number;
  readonly ink: Color;
}
const [WOOD, RED, BLUE, DARK] = [0xd99a5bff, 0xd8472fff, 0x3b78e0ff, 0x33291fff];
const both = (part: (side: 1 | -1) => readonly Stick[]): readonly Stick[] =>
  ([1, -1] as const).flatMap(part);
const legAt = (x: number, to: number): readonly Stick[] =>
  both((side) => [
    { from: [x, 40, 9 * side], to: [to, 8, 14 * side], thick: 8, ink: WOOD },
    { from: [x, 40, 9 * side], thick: 13, ink: RED },
    { from: [to, 7, 14 * side], thick: 14, ink: RED },
  ]);
/** `wag` is how far its tail is to one side. */
const dogWith = (wag: number): readonly Stick[] => [
  ...legAt(-32, -36),
  ...legAt(27, 31),
  { from: [-32, 45, 0], to: [27, 45, 0], thick: 22, ink: WOOD },
  { from: [27, 46, 0], to: [42, 70, 0], thick: 11, ink: WOOD },
  { from: [45, 78, 0], thick: 30, ink: BLUE },
  { from: [54, 74, 0], to: [68, 70, 0], thick: 12, ink: WOOD },
  { from: [72, 71, 0], thick: 9, ink: DARK },
  ...both((side) => [
    { from: [38, 89, 9 * side], to: [30, 97, 17 * side], thick: 8, ink: RED },
    { from: [56, 84, 8 * side], thick: 5, ink: DARK },
  ]),
  { from: [-34, 50, 0], to: [-50, 68, wag * 9], thick: 7, ink: WOOD },
  { from: [-50, 69, wag * 9], thick: 13, ink: BLUE },
];

/** One looks down at it a bit. */
const ABOVE = 0.3;
/** Of its own pixels, so many fit into the height of its box. */
const HIGH = 148;
/** So many milliseconds it takes to turn around once, and to wag its tail. */
const [AROUND, WAGS] = [14_000, 520];
/** Turned like this, one sees all of it. It stands so for whoever wants less motion, and on paper. */
const STILL = 0.5;

function draw(pen: Pencil, turn: number, wag: number, [wide, high]: Point, shade: Color): void {
  const scale = high / HIGH;
  const [x0, y0] = [wide * 0.42, high * 0.82];
  const turned = ([x, y, z]: Spot): Spot => [
    x * Math.cos(turn) + z * Math.sin(turn),
    y,
    z * Math.cos(turn) - x * Math.sin(turn),
  ];
  const seen = ([x, y, z]: Spot): Point => [
    x0 + x * scale,
    y0 + (z * Math.sin(ABOVE) - y * Math.cos(ABOVE)) * scale,
  ];
  /** Where the light from the upper left brings a point on the floor. */
  const below = ([x, y, z]: Spot): Point => seen([x + y * 0.42, 0, z - y * 0.15]);
  const nearness = ([, y, z]: Spot): number => z * Math.cos(ABOVE) + y * Math.sin(ABOVE);
  const parts = dogWith(wag)
    .map(({ from, to = from, ...stick }) => ({
      ...stick,
      ends: [turned(from), turned(to)] as const,
    }))
    .sort((one, other) => {
      const [a, b] = [one, other].map(({ ends: [from, to] }) => nearness(from) + nearness(to));
      return (a ?? 0) - (b ?? 0);
    });
  for (const { ends, thick } of parts) {
    const [from, to] = [below(ends[0]), below(ends[1])];
    const glow = (thick / 2 + 7) * scale;
    pen.beam(from, to, { ink: shade, thick: 0, glow, shine: 0.45, covers: 1 });
  }
  for (const { ends, thick, ink } of parts) {
    pen.beam(seen(ends[0]), seen(ends[1]), { ink, thick: thick * scale, deep: 1 });
  }
}

export const dog = (): Sketch =>
  sketch(
    "A dog of sticks and balls that turns around",
    (pen, { wide, high, time, isCalm, paper }) => {
      const turn = isCalm ? STILL : STILL + (time / AROUND) * 2 * Math.PI;
      const wag = isCalm ? 0 : Math.sin((time / WAGS) * 2 * Math.PI);
      const shade = faded(paper.shadow ?? paper.ink, isDark(paper) ? 0.7 : 0.4);
      draw(pen, turn, wag, [wide, high], shade);
    },
    { key: "dog" },
  );
