// The app for through.spec.ts: a list with buttons that scrolls, a scene behind it that hears of a hand, and on top of all that
// something else each time: what code draws, with or without ears, an image, or only a letter.
import { button, column, drawing, each, fill, picture, screen } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";
import { play } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Home: screen({
    List: column.high(200).scrolls({ Row: button.high(40).many }),
    Beside: button("Beside").wide(80),
    Top: picture.over("Home"),
    // Whoever wants a sketch to cover the page puts it into a box that does.
    Cover: column.over("Home")({ Inside: picture.rest }),
  }),
});
/** What can lie on top. */
export type Top = keyof typeof TOPS;
interface State {
  readonly top: Top;
}
export interface App {
  readonly set: Setter<State>;
  /** All that somebody has done, in this order. */
  readonly heard: string[];
}
const heard: string[] = [];
const draws = (says: string, onPoint?: () => void): Sketch =>
  sketch(
    says,
    (pen, { wide, high }) => pen.beam([0, 0], [wide, high], { ink: 0xc8452f90, thick: 40 }),
    { key: says, ...(onPoint && { onPoint }) },
  );
const SRC =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3C/svg%3E";
const TOPS = {
  drawing: draws("A stripe"),
  ears: draws("A stripe with ears", () => heard.push("ears")),
  image: { says: "An image", src: SRC },
  letter: { says: "A letter", src: null },
  nothing: false,
  cover: false,
};
const behind = sketch("", () => undefined, {
  onPoint: (at) => heard.push(at ? "behind" : "gone"),
});

let set: App["set"] = () => undefined;
const root = document.getElementById("app") as HTMLElement;
play(
  root,
  {
    start: (): State => ({ top: "drawing" }),
    show: ({ top }, change) => {
      set = change;
      const press = (what: string) => (): void => {
        heard.push(what);
      };
      const rows = Array.from({ length: 40 }, (_, id) => id);
      return fill(
        Page,
        "Home",
        {
          Row: each(rows, (id) => ({ says: `Row ${id}`, onPress: press(`Row ${id}`) })),
          Beside: press("Beside"),
          Top: TOPS[top],
          Cover: top === "cover" ? { Inside: draws("Inside") } : false,
        },
        { behind },
      );
    },
  },
  { skin: withoutNames(bones), isPlain: root.dataset["plain"] !== undefined },
);
const app: App = { heard, set: (change) => set(change) };
Object.assign(window, { app });
