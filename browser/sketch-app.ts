// The app for sketches.spec.ts and sketches-picture.spec.ts: boxes that code draws into, in a list that scrolls and glides,
// and something behind the page. It counts how often each of them is drawn.
import {
  button,
  column,
  drawing,
  each,
  fill,
  picture,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import {
  faded,
  type SketchOptions,
  type Pencil,
  type Point,
  type SketchRoom,
  type Sketch,
  sketch,
} from "@fitzzero/quickdraw-ui/sketch";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Home: screen({
    Cards: row({
      Boxes: picture.rest.high(90),
      Lines: picture.rest.high(90),
      Glass: picture.rest.high(90),
      Lights: picture.rest.high(90),
    }),
    Ask: button("Ask").to("Dialog", "opens"),
    List: column.rest.scrolls({
      Item: row.many.high(48)({
        Name: text.rest,
        Level: picture.wide(150).high(12).at("right middle"),
      }),
    }),
    Dialog: column.wide(200).over("Home").at("middle")({ Says: text("Over all of it") }),
  }),
});
const [RED, BLUE, GREEN, WHITE] = [0xe0506eff, 0x4a78f0ff, 0x2aa87cff, 0xffffffff];

/** All that a pencil can do. */
const CARDS = {
  Boxes: (pen: Pencil) => {
    pen.box({ x: 8, y: 8, wide: 40, high: 30 }, { fill: RED });
    pen.box({ x: 20, y: 24, wide: 50, high: 40 }, { fill: faded(BLUE, 0.6), round: 10 });
    pen.box({ x: 60, y: 12, wide: 26, high: 26 }, { fill: 0, edge: GREEN, line: 3, round: 8 });
    pen.box({ x: 30, y: 60, wide: 60, high: 16 }, { fill: WHITE, edge: RED, line: 1, round: 8 });
  },
  Lines: (pen: Pencil) => {
    const wave = Array.from({ length: 40 }, (_, k): Point | undefined =>
      k > 24 && k < 28 ? undefined : [6 + k * 2, 26 + 14 * Math.sin(k / 4)],
    );
    pen.line(wave, { ink: BLUE, until: RED, thick: 2 });
    pen.beam([10, 60], [84, 74], { ink: GREEN, thick: 6 });
    pen.beam([20, 80], [20, 80], { ink: RED, thick: 9 });
    pen.beam([40, 82], [84, 82], { ink: faded(BLUE, 0.2), until: BLUE, thick: 1 });
  },
  Glass: (pen: Pencil) => {
    const upper = Array.from(
      { length: 30 },
      (_, k): Point => [6 + k * 2.8, 30 - 18 * Math.sin(k / 5)],
    );
    const lower = upper.map(([x]): Point => [x, 60]);
    pen.sheet(upper, lower, { ink: BLUE, until: faded(BLUE, 0.1) });
    pen.sheet(
      [
        [14, 62],
        [70, 68],
      ],
      [
        [20, 86],
        [80, 84],
      ],
      { ink: RED, until: GREEN },
    );
    pen.sheet(
      [
        [30, 20],
        [80, 20],
      ],
      [
        [30, 80],
        [80, 80],
      ],
      { ink: faded(WHITE, 0.3), covers: 0 },
    );
  },
  Lights: (pen: Pencil, { wide, high }: SketchRoom) => {
    pen.box({ x: 0, y: 0, wide, high }, { fill: 0x141826ff });
    pen.beam([24, 24], [24, 24], { ink: RED, thick: 0, glow: 22, shine: 0.8 });
    pen.beam([20, 64], [80, 64], { ink: BLUE, thick: 2, glow: 14, shine: 0.4 });
    const wave = Array.from(
      { length: 30 },
      (_, k): Point => [48 + k * 1.3, 24 + 10 * Math.sin(k / 3)],
    );
    pen.line(wave, { ink: GREEN, thick: 1.5, glow: 8, shine: 0.4 });
  },
};

interface State {
  readonly ids: readonly number[];
  readonly level: number;
  readonly isAsked: boolean;
  readonly isBehind: boolean;
  /** The code of this row fails. */
  readonly wrong: number | undefined;
  readonly how: SketchOptions;
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  /** How often each of them has been drawn, by its name. */
  readonly drawn: Record<string, number>;
  /** Where the mouse was in one of them, by its name. */
  readonly pointed: [name: string, at: Point | undefined][];
  readonly wear: (look: "bones" | "quickdraw") => Promise<void>;
}
const drawn: App["drawn"] = {};
const pointed: App["pointed"] = [];
const own = (
  name: string,
  draw: (pen: Pencil, room: SketchRoom) => void,
  how: SketchOptions = {},
): Sketch =>
  sketch(
    `The picture ${name}`,
    (pen, room) => {
      drawn[name] = (drawn[name] ?? 0) + 1;
      draw(pen, room);
    },
    { ...how, onPoint: (at) => pointed.push([name, at && [Math.round(at[0]), Math.round(at[1])]]) },
  );
const meter = (id: number, { level, wrong }: State): Sketch => {
  const part = (20 + ((id * 37 + level) % 80)) / 100;
  return own(
    `${id}`,
    (pen, { wide, high }) => {
      if (id === wrong) {
        throw new Error("no numbers");
      }
      pen.box({ x: 0, y: 0, wide, high }, { fill: 0xd8d4caff });
      pen.box({ x: 0, y: 0, wide: wide * part, high }, { fill: id % 2 === 0 ? BLUE : RED });
    },
    { key: `${id} ${part} ${id === wrong}` },
  );
};
let set: App["set"] = () => undefined;
const asked = document.getElementById("app")?.dataset ?? {};
const count = Number(asked["count"] ?? 12);
const playing = play(
  document.getElementById("app") as HTMLElement,
  {
    start: (): State => ({
      ...{ ids: Array.from({ length: count }, (_, id) => id), level: 0, isAsked: false },
      ...{ isBehind: true, wrong: undefined, how: {} },
    }),
    show: (state, change) => {
      set = change;
      const { ids, isAsked, isBehind, how } = state;
      return fill(
        Page,
        "Home",
        {
          Ask: () => set(() => ({ isAsked: true })),
          Dialog: isAsked && { onClose: () => set(() => ({ isAsked: false })) },
          ...Object.fromEntries(
            Object.entries(CARDS).map(([name, draw]) => [name, own(name, draw, { key: name })]),
          ),
          Item: each(
            ids,
            (id, all: State) => ({ Name: `Item ${id}`, Level: meter(id, all) }),
            state,
          ),
        },
        {
          behind: isBehind
            ? own(
                "behind",
                (pen, { wide, high }) =>
                  pen.box({ x: 4, y: 4, wide: wide - 8, high: high - 8 }, { fill: 0xf3ead2ff }),
                { key: "behind", ...how },
              )
            : undefined,
        },
      );
    },
  },
  { skin: withoutNames(bones), isPlain: asked["plain"] !== undefined },
);
const load = async (look: string): Promise<Skin> => {
  if (look === "bones") {
    return withoutNames(bones);
  }
  return ((await import("../garden/quickdraw")) as { default: Skin }).default;
};
const app: App = {
  ...{ playing, drawn, pointed },
  set: (change) => set(change),
  wear: async (look) => playing.wear(await load(look)),
};
const setPlain = (isPlain: boolean): void => playing.setPlain(isPlain);
Object.assign(window, { app, setPlain });
