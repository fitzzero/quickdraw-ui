// The app for bodies-picture.spec.ts: all that a pencil can draw round, each on a ground of its own, bright or dark.
import { drawing, fill, picture, row, screen } from "@fitzzero/quickdraw-ui/draw";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import {
  type Beam,
  faded,
  type Pencil,
  type Point,
  type Sketch,
  sketch,
} from "@fitzzero/quickdraw-ui/sketch";
import { play } from "@fitzzero/quickdraw-ui/web";

const card = picture.rest.high(100);
const Page = drawing({
  Home: screen({
    Upper: row({ Balls: card, Tubes: card, Lines: card, Bends: card }),
    Lower: row({ Chains: card, Seen: card, Thin: card, Halves: card }),
    Shades: row({ Below: card, Bright: card, Dark: card, Glass: card }),
  }),
});
const [BRIGHT, DARK] = [0xf6ecdcff, 0x14151fff];
const [RED, BLUE, GOLD, GRAY] = [0xc8452fff, 0x4a78f0ff, 0xc8922eff, 0x808890ff];
const SHADE = 0x3a2a14d0;
const at = (x: number, y: number, far: number, turn: number): Point => [
  x + far * Math.cos(turn),
  y + far * Math.sin(turn),
];
const wave = (y: number, high: number): readonly Point[] =>
  Array.from({ length: 40 }, (_, k): Point => [10 + k * 2, y + high * Math.sin(k / 5)]);
const dot = (pen: Pencil, x: number, y: number, how: Beam): void => pen.beam([x, y], [x, y], how);

const CARDS = {
  Balls: [
    BRIGHT,
    (pen: Pencil) => {
      dot(pen, 34, 36, { ink: RED, thick: 52, deep: 1 });
      dot(pen, 78, 20, { ink: BLUE, thick: 22, deep: 1 });
      dot(pen, 78, 46, { ink: GOLD, thick: 12, deep: 1 });
      dot(pen, 26, 82, { ink: GRAY, thick: 24, deep: 0.5 });
      dot(pen, 64, 78, { ink: faded(BLUE, 0.5), thick: 28, deep: 1 });
    },
  ],
  Tubes: [
    DARK,
    (pen: Pencil) => {
      for (let k = 0; k < 12; k++) {
        const turn = (k / 12) * 2 * Math.PI;
        const ink = [GOLD, GRAY, BLUE][k % 3] ?? RED;
        pen.beam(at(48, 50, 16, turn), at(48, 50, 40, turn), { ink, thick: 8, deep: 1 });
      }
    },
  ],
  Lines: [
    BRIGHT,
    (pen: Pencil) => {
      pen.line(wave(24, 11), { ink: BLUE, until: RED, thick: 11, deep: 1 });
      // It has a gap, and one sees through it. So nobody sees where its pieces lie on each other.
      const parted = wave(70, 12).map((point, k) => (k > 17 && k < 24 ? undefined : point));
      pen.line(parted, { ink: faded(GOLD, 0.6), thick: 13, deep: 1 });
    },
  ],
  Bends: [
    DARK,
    (pen: Pencil) => {
      const corners: readonly Point[] = [
        ...([
          [14, 40],
          [44, 14],
          [80, 34],
        ] as const),
        ...([
          [70, 84],
          [24, 78],
          [50, 50],
        ] as const),
      ];
      pen.line(corners, { ink: RED, thick: 10, deep: 1 });
    },
  ],
  Chains: [
    BRIGHT,
    (pen: Pencil) => {
      for (let k = 0; k < 10; k++) {
        const [from, to] = [k, k + 1].map((n): Point => [26 + 6 * Math.sin(n / 3), 90 - n * 8]);
        pen.beam(from ?? [0, 0], to ?? [0, 0], { ink: 0x9a6340ff, thick: 26 - k * 2, deep: 1 });
      }
      pen.beam([58, 14], [84, 86], { ink: GOLD, until: BLUE, thick: 14, deep: 1 });
    },
  ],
  Seen: [
    DARK,
    (pen: Pencil) => {
      pen.beam([14, 20], [82, 20], { ink: GOLD, until: faded(GOLD, 0), thick: 16, deep: 1 });
      pen.beam([14, 46], [82, 52], { ink: BLUE, until: faded(RED, 0.4), thick: 16, deep: 1 });
      pen.line(wave(80, 6), { ink: GRAY, until: faded(GRAY, 0.1), thick: 12, deep: 1 });
    },
  ],
  Thin: [
    BRIGHT,
    (pen: Pencil) => {
      for (const [k, thick] of [1, 2, 3, 4, 6].entries()) {
        pen.beam([12, 14 + k * 16], [84, 22 + k * 14], { ink: RED, thick, deep: 1 });
      }
    },
  ],
  Halves: [
    DARK,
    (pen: Pencil) => {
      for (const [k, deep] of [0.2, 0.4, 0.6, 0.8].entries()) {
        pen.beam([16, 16 + k * 22], [80, 16 + k * 22], { ink: BLUE, thick: 15, deep });
      }
    },
  ],
  // What throws a shadow. Below all of it lies a line, which one sees less of there.
  Below: [
    BRIGHT,
    (pen: Pencil) => {
      pen.beam([4, 60], [92, 60], { ink: BLUE, thick: 6 });
      dot(pen, 32, 34, { ink: SHADE, thick: 0, glow: 28, shine: 0.5, covers: 1 });
      dot(pen, 28, 28, { ink: RED, thick: 30, deep: 1 });
      const [from, to]: Point[] = [
        [26, 78],
        [70, 66],
      ];
      pen.beam(from ?? [0, 0], to ?? [0, 0], { ...{ ink: SHADE, thick: 0, glow: 16 }, covers: 1 });
      pen.beam([22, 72], [66, 60], { ink: GOLD, thick: 12, deep: 1 });
    },
  ],
  // No bend is sharper than its light is wide. There, the engine adds up more of it than an SVG can.
  Bright: [
    BRIGHT,
    (pen: Pencil) => {
      const shade = { ink: SHADE, thick: 0, glow: 14, covers: 1 };
      pen.line(wave(26, 6), shade);
      pen.line(wave(72, 6), { ...shade, ink: 0x000000ff, shine: 0.9, glow: 11 });
    },
  ],
  Dark: [
    DARK,
    (pen: Pencil) => {
      pen.box({ x: 0, y: 30, wide: 96, high: 40 }, { fill: GRAY });
      pen.line(wave(52, 7), { ink: 0x000000c0, thick: 0, glow: 13, shine: 0.7, covers: 1 });
      dot(pen, 74, 46, { ink: 0x000000ff, thick: 0, glow: 20, shine: 1, covers: 1 });
    },
  ],
  Glass: [
    DARK,
    (pen: Pencil) => {
      pen.box({ x: 0, y: 40, wide: 96, high: 14 }, { fill: GOLD });
      // One end of it hides more than the other.
      const fades = { ink: SHADE, until: faded(SHADE, 0.1), thick: 0, glow: 14, covers: 1 };
      pen.beam([18, 46], [80, 46], fades);
      dot(pen, 26, 78, { ink: BLUE, thick: 0, glow: 18, shine: 0.6, covers: 0.5 });
      dot(pen, 70, 78, { ink: BLUE, thick: 0, glow: 18, shine: 0.6, covers: 1 });
      dot(pen, 48, 18, { ink: BLUE, thick: 0, glow: 16, shine: 0.6 });
    },
  ],
} satisfies Record<string, readonly [ground: number, draw: (pen: Pencil) => void]>;

const own = (name: string): Sketch => {
  const [ground, draw] = CARDS[name as keyof typeof CARDS];
  return sketch(
    name,
    (pen, { wide, high }) => {
      pen.box({ x: 0, y: 0, wide, high }, { fill: ground });
      draw(pen);
    },
    { key: name },
  );
};
const all = Object.fromEntries(Object.keys(CARDS).map((name) => [name, own(name)]));
const playing = play(
  document.getElementById("app") as HTMLElement,
  fill(Page, "Home", all as Record<keyof typeof CARDS, Sketch>),
  { skin: withoutNames(bones) },
);
Object.assign(window, { setPlain: (isPlain: boolean) => playing.setPlain(isPlain) });
