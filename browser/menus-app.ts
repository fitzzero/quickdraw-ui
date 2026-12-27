// The app for try-menus' neighbor, menus-stay.spec.ts: a menu that code can close or can't, a dialog that lies over it, and
// something at the end of the page. It runs in a window of its own, and says there what a test can do with it. There are only
// fields in it, because Tab goes past buttons in Safari.
import {
  button,
  column,
  drawing,
  field,
  fill,
  type Filled,
  row,
  screen,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

export interface State {
  readonly isOpen: boolean;
  /** Without that, only its own button closes the menu. */
  readonly canClose: boolean;
  /** A dialog asks something, and lies over the menu. */
  readonly asks: boolean;
}
/** What the window has of it. */
export interface App {
  readonly set: (change: Partial<State>) => void;
  /** Whether the page has done something with the last key, and the browser doesn't any more. */
  isTaken: boolean;
}

const Desk = drawing({
  Desk: screen({
    Bar: row.high(60)({ More: button("More"), Find: field("Find").rest }),
    Last: field("Last"),
    Menu: column.wide(200).over("Desk").below("More")({
      First: field("First"),
      Second: field("Second"),
    }),
    Sure: column.over("Desk").at("middle")({ Ask: title("Sure?"), Why: field("Why") }),
    Note: column.over("Desk").at("bottom right")({ Words: field("Words") }),
  }),
});
const FIELD = { value: "", onType: (): void => undefined };
let state: State = { isOpen: false, canClose: true, asks: false };
const pageNow = ({ isOpen, canClose, asks }: State): Filled =>
  fill(Desk, "Desk", {
    More: () => set({ isOpen: !isOpen }),
    ...{ Find: FIELD, Last: FIELD },
    Menu: isOpen
      ? {
          ...{ First: FIELD, Second: FIELD },
          ...(canClose && { onClose: () => set({ isOpen: false }) }),
        }
      : null,
    Sure: asks ? { Why: FIELD, onClose: null } : null,
    Note: { Words: FIELD, onClose: null },
  });
const root = document.getElementById("app") as HTMLElement;
const playing = play(root, pageNow(state), {
  ...{ skin: bones, isPlain: root.hasAttribute("data-plain") },
});
function set(change: Partial<State>): void {
  state = { ...state, ...change };
  playing.show(pageNow(state));
}
const app: App = { set, isTaken: false };
Object.assign(window, { app });
// Last of all, so it hears what became of a key.
window.addEventListener("keydown", ({ defaultPrevented }) => {
  app.isTaken = defaultPrevented;
});
