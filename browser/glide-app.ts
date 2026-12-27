// The app for glide.spec.ts: pages with lists that change, in a window of their own. It says there what a test can do with it,
// and it keeps for each picture where the engine has drawn the rows, and where the browser had their elements right then.
import {
  button,
  column,
  drawing,
  each,
  fill,
  type Filled,
  picture,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { type How, type Place, play } from "@fitzzero/quickdraw-ui/web";

/**
 * Rows of 50 with a gap of 10. In `List`, a menu stands at the button of a row, and in `Bag`, a switch comes after the last.
 * `Talk` opens at its end, and each of its rows is as high as its words are.
 */
export type Name = "List" | "Bag" | "Groups" | "Tabs" | "Talk";
export interface State {
  readonly page: Name;
  /** In groups, each of them is called as it begins, up to a colon. */
  readonly rows: readonly string[];
  /** While they're on their way, there are gray ones. */
  readonly isLoading: boolean;
  /** Something above the list. */
  readonly notice: string | null;
  /** The name of the row that the menu is open for. */
  readonly menu: string | null;
}
/** What the window has of it. */
export interface App {
  readonly set: (change: Partial<State>, how?: How) => void;
  readonly wear: (skin: keyof typeof SKINS) => void;
  readonly place: () => Place;
  readonly plain: (isPlain: boolean) => void;
  /** Where the browser has all rows right now. */
  readonly twin: () => Picture["twin"];
  /** The names of all rows that somebody has pressed. */
  readonly pressed: string[];
  /** One for each picture since somebody has emptied it. */
  readonly pictures: Picture[];
}
/** Where a row begins on the screen, and how much one sees of it. */
interface Row {
  readonly x: number;
  readonly y: number;
  readonly much: number;
}
export interface Picture {
  readonly time: number;
  /** What the engine has drawn, from the back to the front. */
  readonly drawn: readonly Row[];
  /** Where the browser has the elements of all rows, by their first words, and whether one sees any of them. */
  readonly twin: Readonly<Record<string, readonly [x: number, y: number, isSeen: boolean]>>;
}

const Shop = drawing({
  List: screen({
    Notice: text.onlyIn("notice"),
    List: column.rest.scrolls.states({
      ready: {
        Row: row.many.high(50)({ Who: text.rest, More: button("More") }),
      },
      loading: { Gray: picture.many.high(50) },
    }),
    Menu: column.wide(120).over("List").below("More").at("right")({ Share: button("Share") }),
  }),
  Bag: screen({
    All: column.rest.scrolls({
      Thing: row.many.high(50)({ Who: text.rest }),
      Gift: toggle("Gift"),
    }),
  }),
  Groups: screen({
    All: column.rest.scrolls({
      Group: column.many({ Name: title, Person: row.many({ Who: text.rest }) }),
    }),
  }),
  Tabs: screen({ Bar: row.scrolls({ Tab: button.many }), Rest: text.rest }),
  Talk: screen({ All: column.rest.scrollsFromTheEnd({ Older: button("Older"), Said: text.many }) }),
});
const plain = asLook(bones);
/** The mouse makes a row red. */
const HOVER = { hover: { fill: 0xff0000ff, ms: 0 } };
const SKINS = {
  bones,
  quick: { ...bones, many: { ...bones.many, moves: 100 } },
  atOnce: { ...bones, boxes: { "List.List.Row": { moves: 0 } } },
  red: dress(Shop, { ...plain, boxes: { "List.Row": HOVER } }),
  blue: dress(Shop, {
    ...plain,
    behind: { fill: 0x0000ffff },
    many: { ...plain.many, moves: 500 },
  }),
} satisfies Readonly<Record<string, Skin>>;

let state: State = { page: "List", rows: [], isLoading: false, notice: null, menu: null };
const pressed: string[] = [];
const press = (name: string) => (): void => {
  pressed.push(name);
};
const groupsOf = (rows: readonly string[]): readonly { id: string; people: string[] }[] => {
  const ids = new Set(rows.map((one) => one.split(":")[0] as string));
  return [...ids].map((id) => ({ id, people: rows.filter((one) => one.startsWith(`${id}:`)) }));
};
function pageOf({ page, rows, isLoading, notice, menu }: State): Filled {
  switch (page) {
    case "List":
      return fill(Shop, page, {
        is: notice === null ? null : "notice",
        Notice: notice ?? "",
        List: isLoading ? "loading" : "ready",
        Row: each(rows, (name) => ({
          ...{ Who: name, onPress: press(name) },
          More: () => app.set({ menu: name }),
        })),
        Gray: each([1, 2, 3], () => ({})),
        Menu:
          menu === null ? null : { Share: press("Share"), onClose: () => app.set({ menu: null }) },
      });
    case "Bag":
      return fill(Shop, page, {
        Thing: each(rows, (name) => ({ Who: name, onPress: press(name) })),
        Gift: { on: false, onToggle: press("Gift") },
      });
    case "Groups":
      return fill(Shop, page, {
        Group: each(groupsOf(rows), ({ id, people }) => ({
          Name: id,
          Person: each(people, (name) => ({ Who: name, onPress: press(name) })),
        })),
      });
    case "Talk":
      return fill(Shop, page, { Older: press("Older"), Said: each(rows, (says) => says) });
    default:
      return fill(Shop, page, {
        Tab: each(rows, (name) => ({ says: name, onPress: press(name) })),
        Rest: "Tabs",
      });
  }
}

const pictures: Picture[] = [];
/** The table of places, as the painter hands it over: twelve numbers for each, the place first, and later how much one sees. */
let table = new Float32Array();
const { prototype } = WebGL2RenderingContext;
const { texSubImage2D, drawArraysInstanced } = prototype;
prototype.texSubImage2D = function take(this: WebGL2RenderingContext, ...all: unknown[]): void {
  const [, , , , wide, high, , type, data] = all;
  if (type === this.FLOAT && data instanceof Float32Array) {
    table = data.slice(0, (wide as number) * (high as number) * 4);
  }
  Reflect.apply(texSubImage2D, this, all);
} as typeof prototype.texSubImage2D;
prototype.drawArraysInstanced = function draw(...all): void {
  Reflect.apply(drawArraysInstanced, this, all);
  pictures.push({ time: performance.now(), drawn: drawnNow(), twin: twinNow() });
};
/** The page has the first place, and each box in it that scrolls has one after that. Then comes one for each row. */
const drawnNow = (): readonly Row[] =>
  Array.from({ length: table.length / 12 }, (_, k) => {
    const [x = 0, y = 0] = table.subarray(k * 12);
    return { x, y, much: Math.round((table[k * 12 + 8] ?? 0) * 1000) / 1000 };
  }).slice(1 + root.querySelectorAll(".v,.w").length);
function twinNow(): Picture["twin"] {
  const [view] = root.querySelectorAll(".v");
  const { left, top, right, bottom } = (view ?? root).getBoundingClientRect();
  const all = [...root.querySelectorAll(".r>*")].map((element) => {
    const rect = element.getBoundingClientRect();
    // More than a pixel of it, because a browser can also scroll by half of one.
    const isSeen =
      Math.min(rect.bottom - top, bottom - rect.top) > 1 &&
      Math.min(rect.right - left, right - rect.left) > 1;
    const [words = element] = element.querySelectorAll("h1,h2,h3,p,span");
    return [words.textContent ?? "", [rect.x, rect.y, isSeen]] as const;
  });
  return Object.fromEntries(all);
}

const root = document.getElementById("app") as HTMLElement;
const isPlain = root.hasAttribute("data-plain");
const playing = play(root, pageOf(state), { skin: bones, isPlain });
const app: App = {
  ...{ pressed, pictures },
  set: (change, how) => {
    state = { ...state, ...change };
    playing.show(pageOf(state), how);
  },
  wear: (skin) => playing.wear(SKINS[skin]),
  place: () => playing.place(),
  plain: (isIt) => playing.setPlain(isIt),
  twin: () => twinNow(),
};
Object.assign(window, { app });
