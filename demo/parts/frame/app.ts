import { type Fill, fill, type Link } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const PAGES = ["Ships", "Cargo", "People", "Account"] as const;
type Page = (typeof PAGES)[number];
interface State {
  readonly at: Page;
  /** A phone has the side bar in a drawer. */
  readonly isPhone: boolean;
  readonly isDrawer: boolean;
  readonly isMenu: boolean;
}

const linkTo = (page: Page, at: Page): Link => ({ to: `#${page}`, on: page === at });
const sidebarOf = ({ at }: State, set: Setter<State>): Fill<typeof Drawing, "Ships.Sidebar"> => ({
  Ships: linkTo("Ships", at),
  Cargo: linkTo("Cargo", at),
  People: linkTo("People", at),
  Me: { onPress: () => set(({ isMenu }) => ({ isMenu: !isMenu })), says: "My account" },
  Face: { src: null, letter: "Ada" },
  "My name": "Ada Moss",
});
function myMenuOf(
  { at, isMenu }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Ships.My menu"> | null {
  const close = (): void => set(() => ({ isMenu: false }));
  // Your app also signs them out.
  return isMenu ? { Account: linkTo("Account", at), Leave: close, onClose: close } : null;
}
const deskOf = (now: State, set: Setter<State>): Fill<typeof Drawing, "Ships"> => ({
  ...sidebarOf(now, set),
  Where: now.at,
  New: () => undefined,
  ...mainOf(now),
  "My menu": myMenuOf(now, set),
});
function phoneOf(now: State, set: Setter<State>): Fill<typeof Drawing, "Ships phone"> {
  const close = (): void => set(() => ({ isDrawer: false, isMenu: false }));
  return {
    "Open menu": () => set(() => ({ isDrawer: true })),
    Where: now.at,
    New: { onPress: () => undefined, called: "New ship" },
    Main: mainOf(now),
    Sidebar: now.isDrawer ? { ...sidebarOf(now, set), onClose: close } : null,
    "My menu": myMenuOf(now, set),
  };
}

const mainOf = ({ at }: State): Fill<typeof Drawing, "Ships.Main"> => ({
  Words: `Here is the page “${at}”.`,
});

export const app: Screen<State> = {
  start: () => ({ at: "Ships", isPhone: false, isDrawer: false, isMenu: false }),
  follow: (set) => {
    const narrow = matchMedia("(max-width: 700px)");
    const tell = (): void => {
      const at = PAGES.find((page) => location.hash === `#${page}`) ?? "Ships";
      set(() => ({ at, isPhone: narrow.matches, isDrawer: false, isMenu: false }));
    };
    tell();
    addEventListener("hashchange", tell);
    narrow.addEventListener("change", tell);
    return () => {
      removeEventListener("hashchange", tell);
      narrow.removeEventListener("change", tell);
    };
  },
  show: (now, set) =>
    now.isPhone
      ? fill(Drawing, "Ships phone", phoneOf(now, set))
      : fill(Drawing, "Ships", deskOf(now, set)),
};
