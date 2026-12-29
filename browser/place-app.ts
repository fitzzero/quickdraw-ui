// The app for place.spec.ts: some pages around the chats of a lamp shop, all with the same sidebar. It runs in a window of
// its own, and says there what a test can do with it.
import {
  box,
  button,
  column,
  drawing,
  each,
  field,
  type Fill,
  fill,
  type Filled,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { type ShowOptions, type PagePlace, play } from "@fitzzero/quickdraw-ui/web";

export interface Chat {
  readonly id: string;
  /** With more to say, a row is higher. */
  readonly more?: string;
}
/**
 * `Asking` is the page of a chat with a dialog that is open. `Own` shows the same as `Chats`, but has a state of its own, and
 * another shape for a narrow window. `Log` opens at its last chat, and so does the strip below that.
 */
export type Name = "Chats" | "Long" | "Log" | "Chat" | "Asking" | "Own";
export interface Going {
  readonly at?: unknown;
  /** Other chats come with it. */
  readonly chats?: readonly Chat[];
  /** What the page lies on is in another color then. */
  readonly skin?: "red" | "blue";
}
/** What the window has of it. */
export interface App {
  /** Goes to a page, there and back. */
  readonly go: (page: Name, how: Going) => void;
  readonly place: () => PagePlace;
  /** The chats that the lists have. Without any, they're on their way, and there are gray lines. */
  readonly set: (chats: readonly Chat[] | undefined) => void;
  /** Goes on to a page as the README says it, so that the browser can go back. */
  readonly link: (page: Name) => void;
  /** The window is a narrow one now, or it isn't any more. */
  readonly turn: (isNarrow: boolean) => void;
  /** How far the list was scrolled in each picture of the screen, since the last `go`. */
  readonly seen: number[];
}

const Shop = drawing({
  Frame: screen.row({
    Sidebar: column.wide(200)({
      Brand: title("The lamp shop"),
      Places: column.rest.scrolls({ Shelf: link.many }),
      Find: field("Find a lamp"),
    }),
  }),
  Chats: screen.row({
    Sidebar: same("Frame.Sidebar"),
    Main: column.rest({
      Heading: title("Your chats"),
      List: column.rest.scrolls.states({
        ready: {
          Head: text("All of them"),
          Row: row.many.to("Chat")({ Who: text.rest, More: button("More") }),
        },
        loading: { Gray: box.many.high(60) },
      }),
    }),
  }),
  // From 200 rows on, a list with a height for them has only those around what one sees.
  Long: screen.row({
    Sidebar: same("Frame.Sidebar"),
    Main: column.rest({
      Heading: title("All chats"),
      List: column.rest.scrolls({
        Row: row.many.high(60).to("Chat")({ Who: text.rest, More: button("More") }),
      }),
    }),
  }),
  Log: screen.row({
    Sidebar: same("Frame.Sidebar"),
    Main: column.rest({
      Heading: title("The log"),
      List: column.rest.scrollsFromTheEnd({
        Older: button("Older ones").at("top middle"),
        Row: row.many({ Who: text.rest, More: button("More") }),
        Seen: text("Everybody has seen that"),
      }),
      Strip: row.scrollsFromTheEnd({ Tag: text.many }),
    }),
  }),
  Chat: screen.row({
    Sidebar: same("Frame.Sidebar"),
    Main: column.rest({
      Heading: title("One chat").to("Chats"),
      Back: button("Back"),
      Said: text("Hello"),
    }),
    Sure: column.over("Chat").at("middle")({ Really: title("Really?"), Yes: button("Yes") }),
  }),
  Narrow: screen({ Main: same("Chats.Main") }),
});
const { dark: _dark, ...plain } = asLook(bones);
const SKINS = {
  red: dress(Shop, { ...plain, behind: { fill: 0xff0000ff } }),
  blue: dress(Shop, { ...plain, behind: { fill: 0x0000ffff } }),
};

const nothing = (): void => undefined;
const numbers = (count: number): readonly number[] => Array.from({ length: count }, (_, at) => at);
let [chats, shown]: [readonly Chat[] | undefined, Name] = [
  numbers(200).map((at) => ({ id: `Chat ${at}` })),
  "Chats",
];
let typed = "";
let turn: App["turn"] = nothing;

const Row = ({ id, more = "" }: Chat): Fill<typeof Shop, "Chats.Row"> => ({
  Who: id + more,
  More: nothing,
  onPress: nothing,
});
const shelves = each(numbers(40), (at) => ({ to: `#${at}`, says: `Shelf ${at}` }));
const sidebar = (): Fill<typeof Shop, "Frame.Sidebar"> => ({
  Shelf: shelves,
  Find: {
    value: typed,
    onType: (what) => {
      typed = what;
      playing.show(pageOf(shown));
    },
  },
});
const mainOf = () => ({
  List: chats ? ("ready" as const) : ("loading" as const),
  Row: each(chats, Row),
  Gray: each([1, 2, 3], () => ({})),
});
const own: Screen<{ readonly isNarrow: boolean }> = {
  start: () => ({ isNarrow: false }),
  follow: (set) => {
    turn = (isNarrow) => {
      set(() => ({ isNarrow }));
    };
    return nothing;
  },
  show: ({ isNarrow }) =>
    isNarrow
      ? fill(Shop, "Narrow", { Main: mainOf() })
      : fill(Shop, "Chats", { Sidebar: sidebar(), ...mainOf() }),
};
function pageOf(name: Name): Filled | typeof own {
  const Sidebar = sidebar();
  switch (name) {
    case "Own":
      return own;
    case "Chats":
      return fill(Shop, name, { Sidebar, ...mainOf() });
    case "Long":
      return fill(Shop, name, { Sidebar, Row: each(chats, Row) });
    case "Log":
      return fill(Shop, name, {
        ...{ Sidebar, Older: nothing, Row: each(chats, Row) },
        Tag: each(chats, ({ id }) => id),
      });
    default: {
      const Sure = name === "Asking" ? { Yes: nothing, onClose: nothing } : null;
      return fill(Shop, "Chat", { Sidebar, Heading: nothing, Back: nothing, Sure });
    }
  }
}

const root = document.getElementById("app") as HTMLElement;
const isPlain = root.hasAttribute("data-plain");
history.replaceState(null, "", location.pathname);
const playing = play(root, pageOf(shown), { skin: bones, isPlain });
const seen: number[] = [];
const look = (): void => {
  const view = root.querySelector('[aria-label="List"]');
  if (view) {
    seen.push(view.scrollTop);
  }
  requestAnimationFrame(look);
};
requestAnimationFrame(look);
const app: App = {
  seen,
  go: (name, { at, chats: others = chats, skin }) => {
    [shown, chats] = [name, others];
    seen.length = 0;
    playing.show(pageOf(name), { at: at as ShowOptions["at"], skin: skin && SKINS[skin] });
  },
  place: () => playing.place(),
  set: (all) => {
    chats = all;
    playing.show(pageOf(shown));
  },
  link: (name) => {
    shown = name;
    history.replaceState(playing.place(), "");
    history.pushState(null, "", `?${name}`);
    playing.show(pageOf(name), { at: "start" });
  },
  turn: (isNarrow) => {
    turn(isNarrow);
  },
};
Object.assign(window, app);
addEventListener("popstate", ({ state }) => {
  shown = (location.search.slice(1) || "Chats") as Name;
  playing.show(pageOf(shown), { at: state ?? "start" });
});
