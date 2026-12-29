// The app for strip.spec.ts: sketches that are the rows of a list themselves, one on a panel at an angle, some that fill a list
// with round corners, and one behind the page.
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
import { asLook, dress as dressFlat } from "@fitzzero/quickdraw-ui/flesh";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Point, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Home: screen({
    Head: row.high(48)({ First: button("First").rest, Last: button("Last") }),
    Strip: row.high(56)({ Chart: picture.many.wide(80).high(40) }),
    Body: row.rest({
      Panel: column.wide(300)({ Name: text("A panel"), Meter: picture.high(12) }),
      Round: column.rest.scrolls({ Card: row.many.high(70)({ Full: picture.rest }) }),
    }),
  }),
});
export interface State {
  /** So much of each of them is full, from 0 to 1. */
  readonly level: number;
  /** The color behind the page. */
  readonly behind: number | undefined;
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  readonly pressed: string[];
  /** Where somebody was in one of the cards, or `undefined` once they were gone. */
  readonly pointed: (Point | undefined)[];
  /** This one is drawn with another color, though the page is the same. */
  readonly tint: { ink: number };
  readonly wear: (look: "bones" | "flat" | "solid" | "turned") => void;
}
export const [RED, BLUE, SAND] = [0xe0506eff, 0x4a78f0ff, 0xf3ead2ff];
const [pressed, pointed]: [string[], (Point | undefined)[]] = [[], []];
const tint = { ink: BLUE };
const meter = (name: string, level: number): Sketch =>
  sketch(
    `${name}, ${Math.round(level * 100)} %`,
    (pen, { wide, high }) => {
      pen.box({ x: 0, y: 0, wide: wide * level, high }, { fill: tint.ink });
    },
    { key: `${name} ${level}` },
  );
const card = (id: number): Sketch =>
  sketch(
    `Card ${id}`,
    (pen, { wide, high }) => {
      pen.box({ x: 0, y: 0, wide, high }, { fill: id % 2 === 0 ? RED : BLUE });
      pen.beam([0, high - 1], [wide, high - 1], { ink: 0xffffffff, thick: 2 });
    },
    { key: id, onPoint: (at) => pointed.push(at) },
  );
const plain = withoutNames(bones);
const around = {
  "Home.Body.Round": { round: 28, pad: 0, gap: 0 },
  "Home.Body.Round.Card": { pad: 0, line: 0, round: 0 },
} as const;
/** The same page, drawn by each program that there is. */
const LOOKS = {
  // Its boxes have a padding, so its corners have to be rounder to get to what is inside.
  bones: { ...plain, boxes: { "Home.Body.Round": { round: 120 } } },
  flat: dressFlat(Page, { ...asLook(plain), boxes: around }),
  solid: dress(Page, { ...asLook(plain), boxes: around }),
  turned: dress(Page, {
    ...asLook(plain),
    boxes: { ...around, "Home.Body.Panel": { fill: 0xdfe8f7ff, turned: { right: 12 } } },
  }),
} as const;
let set: App["set"] = () => undefined;
const root = document.getElementById("app") as HTMLElement;
const playing = play(
  root,
  {
    start: (): State => ({ level: 0.5, behind: SAND }),
    show: ({ level, behind }, change) => {
      set = change;
      return fill(
        Page,
        "Home",
        {
          First: () => pressed.push("First"),
          Last: () => pressed.push("Last"),
          Chart: each([1, 2, 3], (id, much: number) => meter(`Chart ${id}`, much), level),
          Meter: meter("Meter", level),
          Card: each(
            Array.from({ length: 12 }, (_, id) => id),
            (id) => ({ Full: card(id) }),
          ),
        },
        {
          behind:
            behind === undefined
              ? undefined
              : sketch(
                  "",
                  (pen, { wide, high }) => {
                    pen.box({ x: 4, y: 4, wide: wide - 8, high: high - 8 }, { fill: behind });
                  },
                  { key: behind },
                ),
        },
      );
    },
  },
  { skin: LOOKS.turned, isPlain: root.dataset["plain"] !== undefined },
);
const app: App = {
  ...{ playing, pressed, pointed, tint, set: (change) => set(change) },
  wear: (look) => playing.wear(LOOKS[look]),
};
const setPlain = (isPlain: boolean): void => playing.setPlain(isPlain);
Object.assign(window, { app, setPlain });
