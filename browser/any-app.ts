// The app for heard.spec.ts and larger.spec.ts: any page of a drawing as it runs, filled as in the lab. A test gives it the
// drawing, and asks what is there.
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { choices, type Picked, sample } from "#twin/sample";
import type { Drawing, Filled } from "@fitzzero/quickdraw-ui/draw";
import { bones, larger, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { findRoom, namesOn } from "../demo/garden/room";
import { Comparison } from "../demo/same/compare";
import { bringAll } from "./bring-all";

/** A page of the drawing, in a state that somebody can pick there. */
export interface Asked {
  readonly screen: string;
  readonly picked?: Picked;
  /** The engine draws it. Without that, the browser does. */
  readonly isDrawn?: boolean;
}
export interface Sized {
  readonly screen: string;
  readonly wide: number;
  readonly high: number;
}
/** What the window has of it. */
export interface App {
  /** From now on, it's about this drawing. Its pages come back. `look` is a file in garden/, or none for the bones alone. */
  readonly take: (text: string, look?: string) => Promise<readonly Sized[]>;
  /** All that somebody can pick on a page: nothing, and then one thing after the other. */
  readonly picks: (screen: string) => readonly Picked[];
  readonly show: (asked: Asked) => void;
  /** Writes it as a build does, long before any code comes, and then lets the code come. */
  readonly write: (asked: Asked) => void;
  /** Lets the code come to what is written there. `by` is for letters so many times as large. */
  readonly play: (isDrawn?: boolean, by?: number) => void;
  /** The code goes, and the page stays. */
  readonly close: () => void;
  /** Nothing is left of the page before, not even its style sheets, and there is this much room for the next one. */
  readonly clear: (size: Sized) => void;
  /** Where each box stands that somebody sees, to a tenth of a pixel. */
  readonly places: () => readonly string[];
  /** Puts on the bones with the names of all boxes, or the skin of now with letters so many times as large. */
  readonly wear: (by?: number) => void;
  /** What has too little room there. */
  readonly room: () => readonly string[];
  /** Which boxes the engine puts elsewhere than the browser, with letters so many times as large, and how many there are. */
  readonly compare: (asked: Asked, size: Sized, by: number) => readonly [number, ...string[]];
}

/** What a test hands over is a text. So no word in it has brought along what a table, a choice or a slider needs. */
bringAll();

const root = document.getElementById("app") as HTMLElement;
const place = document.createElement("div");
document.body.append(place);
let tree: Tree = readText("").tree;
let skin: Skin = withoutNames(bones);
let playing: Playing | undefined;
let shown: Filled | undefined;
const pageOf = ({ screen, picked = {} }: Asked): Filled =>
  (shown = { drawing: tree as unknown as Drawing, screen, values: sample(tree, screen, picked) });

/** What stands between a table and its rows has no place of its own before the code comes: all rows share one grid then. */
const isAroundRows = (one: Element): boolean =>
  one.closest("[role=table]") !== null && !one.role && one.querySelector("[role=row]") !== null;

const app: App = {
  take: async (text, look) => {
    playing?.close();
    [playing, tree] = [undefined, readText(text).tree];
    if (look !== undefined) {
      ({ default: skin } = (await import(`../garden/${look}.ts`)) as { default: Skin });
    }
    return tree.boxes
      .filter(({ kind }) => kind === "screen")
      .map(({ name, wide = 390, high = 844 }) => ({ screen: name, wide, high }));
  },
  picks: (screen) => [
    {},
    ...choices(tree, screen).flatMap(({ key, states }): readonly Picked[] =>
      states ? states.map((state) => ({ [key]: [state] })) : [{ [key]: true }],
    ),
  ],
  show: (asked) => {
    const [page, isPlain] = [pageOf(asked), asked.isDrawn !== true];
    playing ??= play(root, page, { skin, isPlain, isFlat: true });
    playing.show(page);
    playing.setPlain(isPlain);
  },
  write: (asked) => {
    const { head, body } = write(pageOf(asked), skin);
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  play: (isDrawn = false, by = 1) => {
    playing = shown && play(root, shown, { skin: larger(skin, by), isPlain: !isDrawn });
  },
  close: () => playing?.close(),
  clear: ({ wide, high }) => {
    playing?.close();
    playing = undefined;
    for (const sheet of document.querySelectorAll("style[data-qd]")) {
      sheet.remove();
    }
    root.replaceChildren();
    Object.assign(root.style, { width: `${wide}px`, height: `${high}px` });
  },
  places: () =>
    [...root.querySelectorAll("[class^=b]")].flatMap((one) => {
      const { x, y, width, height } = one.getBoundingClientRect();
      const sizes = [x, y, width, height].map((size) => Math.round(size * 10) / 10);
      const isSeen = one.checkVisibility() && !isAroundRows(one);
      return isSeen ? [`${one.className}: ${sizes.join(" ")}`] : [];
    }),
  wear: (by) => playing?.wear(by === undefined ? bones : larger(skin, by)),
  room: () => (shown ? findRoom(root, namesOn(tree, shown.screen, skin)) : []),
  compare: ({ screen, picked = {} }, { wide, high }, by) => {
    const { boxes, differences } = new Comparison(place, larger(skin, by)).of(
      ...([tree, screen, sample(tree, screen, picked), wide, high] as const),
    );
    place.replaceChildren();
    const lost = differences.map(({ box, by: far }) => `${box} is ${far.toFixed(1)} off`);
    return [boxes, ...lost];
  },
};
Object.assign(window, { app });
