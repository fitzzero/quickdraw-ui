// The app for ahead.spec.ts: a page that a build wrote, and code that only comes when the test says so. It runs in a window
// of its own.
import {
  button,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  picture,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { type PagePlace, play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Shop = drawing({
  Home: screen({
    Head: row.high(64)({ Logo: picture.wide(48).high(48), Heading: title("The lamp shop").rest }),
    Find: field("Find a lamp"),
    Kind: choice("Any kind"),
    Ask: button("Ask us"),
    Lamps: column.rest.scrolls({
      Lamp: row.many.high(50)({ Name: text.rest, Buy: button("Buy") }),
    }),
    Sure: column.over("Home").at("middle")({ Really: title("Really?"), Yes: button("Yes") }),
  }),
  Other: screen({ Head: same("Home.Head"), Said: text("Nothing here yet") }),
});
interface State {
  readonly page: "Home" | "Other";
  readonly draft: string;
  readonly kind: string | null;
  readonly isAsking: boolean;
  /** Without any, they're still on their way. */
  readonly lamps: readonly number[] | undefined;
  /** One sees through the middle of the logo. */
  readonly isRing: boolean;
}
/** What the window has of it. */
export interface App {
  /** What a build does. */
  readonly write: (more: Partial<State>) => void;
  /** And then its code comes. */
  readonly play: (how: { readonly at?: PagePlace | undefined; readonly isPlain?: boolean }) => void;
  readonly set: (more: Partial<State>) => void;
  readonly now: () => State;
  readonly place: () => PagePlace;
  /** The code goes, and the page stays. */
  readonly close: () => void;
  /** How often the state has begun. */
  begun: number;
}

/** More than a page that runs would write at once. */
export const KINDS: readonly string[] = [
  ...["Desk", "Floor", "Wall", "Ceiling", "Garden", "Street", "Storm", "Reading", "Night"],
  ...["Bicycle", "Ship", "Tent", "Piano", "Lava", "Pocket"],
];

const root = document.getElementById("app") as HTMLElement;
const nothing = (): void => undefined;
const drawn = (path: string) => ({
  src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path fill="#c2410c" fill-rule="evenodd" d="${path}"/></svg>`)}`,
  says: "Lamps",
});
const [FULL, RING] = [drawn("M0 0h48v48H0z"), drawn("M0 0h48v48H0zM6 6v36h36V6z")];
let state: State = {
  ...{ page: "Home", draft: "", kind: null, isAsking: false, isRing: false },
  lamps: Array.from({ length: 100 }, (_, at) => at),
};
let change: (more: Partial<State>) => void = nothing;
function pageOf({ page, draft, kind, isAsking, lamps, isRing }: State): Filled {
  const Logo = isRing ? RING : FULL;
  if (page === "Other") {
    return fill(Shop, page, { Head: { Logo } });
  }
  return fill(Shop, page, {
    ...{ Logo, Find: { value: draft, onType: (now) => change({ draft: now }) } },
    Kind: { value: kind, options: KINDS, onChoose: (next: string) => change({ kind: next }) },
    Ask: () => change({ isAsking: true }),
    Lamp: each(
      lamps?.map((id) => ({ id })),
      ({ id }) => ({ Name: `Lamp ${id}`, Buy: nothing }),
    ),
    Sure: isAsking ? { Yes: nothing, onClose: () => change({ isAsking: false }) } : null,
  });
}
const app: App = {
  begun: 0,
  write: (more) => {
    state = { ...state, ...more };
    const { head, body } = write(pageOf(state), bones);
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  play: ({ at, isPlain = false }) => {
    const first = state;
    const own: Screen<State> = {
      start: () => {
        app.begun++;
        return first;
      },
      follow: (set) => {
        change = (more) => set(() => more);
        return nothing;
      },
      show: (now) => {
        state = now;
        return pageOf(now);
      },
    };
    playing = play(root, own, { skin: bones, at, isPlain });
  },
  set: (more) => change(more),
  now: () => state,
  place: () => (playing as Playing).place(),
  close: () => (playing as Playing).close(),
};
let playing: Playing | undefined;
Object.assign(window, { app });
