// The app for turned.spec.ts: two panels that stand at an angle, with everything on them that somebody can use. Each row of the
// list has a color of its own, so that a test can read out of a picture which one stands there.
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  picture,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";
import { asLook, type Degrees, type Turned } from "@fitzzero/quickdraw-ui/flesh";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Home: screen({
    Head: row.high(48)({
      Title: title("Two panels").rest,
      Ask: button("Ask").to("Dialog", "opens"),
    }),
    Row: row.rest({
      Left: column.wide(280)({
        Name: text("On the left"),
        Search: field("Search"),
        List: column.rest.scrolls({
          Item: row.many.high(40)({ Says: text, Mark: picture.rest }),
        }),
        Mute: toggle("Mute"),
      }),
      Middle: column.rest({ Where: text("In the middle") }),
      Right: column.wide(280)({
        Other: text("On the right"),
        More: button("More").to("Menu", "opens"),
        Lines: text(
          "The quick brown fox jumps over the lazy dog, and nobody has to turn their head to read that.",
        ),
        Menu: column.over("Right").below("More")({ One: button("One"), Two: button("Two") }),
      }),
    }),
    Dialog: column.wide(260).over("Home").at("middle")({ Flat: text("This one is flat") }),
  }),
});
export interface State {
  readonly items: readonly number[];
  readonly isAsked: boolean;
  readonly isOpen: boolean;
  readonly isMute: boolean;
  readonly search: string;
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  /** What somebody has pressed. */
  readonly pressed: string[];
  /** Puts on the same look with these angles, or without any. */
  readonly turn: (left?: Turned, right?: Turned) => void;
  /** At which of these points the picture shows another row than the one that the browser finds there. */
  readonly scan: (
    png: string,
    points: readonly (readonly [x: number, y: number])[],
  ) => Promise<Scan>;
}
export interface Scan {
  readonly wrong: readonly string[];
  /** How many of them are on a row at all. */
  readonly found: number;
}
const pressed: string[] = [];
/** The same number is in the red and in the blue of it. So nothing between two of them is taken for a third one. */
const mark = (id: number): Sketch =>
  sketch(
    "",
    (pen, { wide, high }) => {
      const code = 5 + id * 8;
      pen.box(
        { x: 0, y: 0, wide, high },
        { fill: ((code << 24) | (200 << 16) | (code << 8) | 255) >>> 0 },
      );
    },
    { key: id },
  );
const plain = asLook(withoutNames(bones));
const lookWith = (left?: Turned, right?: Turned) =>
  dress(Page, {
    ...plain,
    kinds: {
      ...plain.kinds,
      row: { ...plain.kinds.row, hover: { rises: 6, leans: 3, fill: 0xffe9a8ff } },
    },
    // Nobody sees through one that goes past another.
    many: { ...plain.many, fill: 0xf8f6f0ff },
    boxes: {
      ...(left && { "Home.Row.Left": { fill: 0xdfe8f7ff, turned: left } }),
      ...(right && { "Home.Row.Right": { fill: 0xf7dfe8ff, turned: right } }),
    },
  });
const asked = new URLSearchParams(document.getElementById("app")?.dataset["asks"] ?? "");
const by = Number(asked.get("by") ?? 9) as Degrees;
let set: App["set"] = () => undefined;
const playing = play(
  document.getElementById("app") as HTMLElement,
  {
    start: (): State => ({
      ...{ items: Array.from({ length: 30 }, (_, id) => id), isAsked: false, isOpen: false },
      ...{ isMute: false, search: "" },
    }),
    show: ({ items, isAsked, isOpen, isMute, search }, change) => {
      set = change;
      const press = (name: string) => () => void pressed.push(name);
      return fill(Page, "Home", {
        Ask: () => set(() => ({ isAsked: true })),
        Search: { value: search, onType: (says) => set(() => ({ search: says })) },
        Item: each(items, (id) => ({
          ...{ Says: `Item ${id}`, Mark: mark(id), onPress: press(`Item ${id}`) },
        })),
        Mute: { on: isMute, onToggle: (on) => set(() => ({ isMute: on })) },
        More: () => set((now) => ({ isOpen: !now.isOpen })),
        Menu: isOpen
          ? { onClose: () => set(() => ({ isOpen: false })), One: press("One"), Two: press("Two") }
          : null,
        Dialog: isAsked && { onClose: () => set(() => ({ isAsked: false })) },
      });
    },
  },
  {
    skin: lookWith({ right: by }, { left: by }),
    isPlain: document.getElementById("app")?.dataset["plain"] !== undefined,
  },
);
/** The number of the row whose color this is. */
const idOf = ([red = 0, green = 0, blue = 0]: ArrayLike<number> & Iterable<number>):
  | number
  | undefined => (green === 200 && red === blue && (red - 5) % 8 === 0 ? (red - 5) / 8 : undefined);
const scan: App["scan"] = async (png, points) => {
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [image.width, image.height];
  const pen = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  pen.drawImage(image, 0, 0);
  const colorAt = (x: number, y: number): Uint8ClampedArray =>
    pen.getImageData(Math.floor(x * devicePixelRatio), Math.floor(y * devicePixelRatio), 1, 1).data;
  const seen = points.map(([x, y]) => {
    const pressable = document.elementFromPoint(x, y)?.closest("[data-press]");
    const [, own] = /Item (\d+)/.exec(pressable?.textContent ?? "") ?? [];
    // A picture puts a row on a whole pixel, and an element can end between two of them. So the edge of one isn't asked.
    const [id, above, below] = [0, -1, 1].map((down) => idOf(colorAt(x, y + down)));
    const isInside = id === above && id === below;
    return { x, y, own: own && Number(own), id: isInside ? id : undefined };
  });
  const wrong = seen.filter(({ own, id }) => id !== undefined && id !== own);
  return {
    wrong: wrong.map(({ x, y, own, id }) => `${x}, ${y}: one sees ${id}, and it's ${own}`),
    found: seen.filter(({ id }) => id !== undefined).length,
  };
};
const app: App = {
  ...{ playing, pressed, scan },
  set: (change) => set(change),
  turn: (left, right) => playing.wear(lookWith(left, right)),
};
const setPlain = (isPlain: boolean): void => playing.setPlain(isPlain);
Object.assign(window, { app, setPlain });
