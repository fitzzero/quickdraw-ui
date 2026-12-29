// The app for translated.spec.ts: a dinner with words in every kind of box. A test translates the page, and the app goes on
// changing it.
import {
  button,
  column,
  drawing,
  each,
  type Fill,
  field,
  fill,
  type Filled,
  link,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { watch } from "@fitzzero/quickdraw-ui/checks";

const Dinner = drawing({
  Dinner: screen({
    Heading: title("What do we eat?"),
    Intro: text("Everybody brings something"),
    // Two that share the rest have their words one step further in.
    Halves: row({ Left: text("Starters").rest, Right: text("Desserts").rest }),
    Dishes: column.rest.scrolls({
      Dish: row.many({
        ...{ Name: text.rest, Who: text, Take: button("I bring this"), More: button("⋯") },
      }),
    }),
    Loud: toggle("With music"),
    Older: link("All dinners"),
    Write: row({ Words: field("Add a dish").rest, Add: button("Add") }),
    Menu: column.over("Dinner").below("More")({ Remove: button("Remove") }),
  }),
});
interface Dish {
  readonly id: number;
  readonly name: string;
  readonly who: string;
}
export interface State {
  readonly dishes: readonly Dish[];
  readonly hint: string;
  readonly isLoud: boolean;
  /** The menu of a dish. */
  readonly isOpen: boolean;
}
/** What the window has of it. */
export interface App {
  /** What a build does, long before any code comes. */
  readonly write: () => void;
  readonly play: (isPlain: boolean) => void;
  readonly set: (change: Partial<State>) => void;
  readonly state: () => State;
  /** Who has drawn the page since then, and what `watch` says. */
  readonly drawn: string[];
  readonly said: string[];
}

let state: State = {
  dishes: [
    { id: 1, name: "Onion soup", who: "Ada" },
    { id: 2, name: "Carrot cake", who: "Ben" },
    { id: 3, name: "Green salad", who: "Cleo" },
  ],
  hint: "Add a dish",
  isLoud: false,
  isOpen: false,
};
const nothing = (): void => undefined;
const rowOf = ({ name, who }: Dish): Fill<typeof Dinner, "Dish"> => ({
  ...{ Name: name, Who: who, Take: nothing, More: () => app.set({ isOpen: !state.isOpen }) },
});
const pageNow = (): Filled =>
  fill(Dinner, "Dinner", {
    Dish: each(state.dishes, rowOf),
    Loud: { on: state.isLoud, onToggle: (isLoud) => app.set({ isLoud }) },
    Older: "#older",
    Words: { value: "", onType: nothing, says: state.hint },
    Add: nothing,
    Menu: state.isOpen ? { Remove: nothing, onClose: () => app.set({ isOpen: false }) } : null,
  });
const root = document.getElementById("app") as HTMLElement;
let playing: Playing | undefined;
const app: App = {
  write: () => {
    const { head, body } = write(pageNow(), bones);
    document.head.insertAdjacentHTML("beforeend", head);
    root.className = "qd";
    root.innerHTML = body;
  },
  play: (isPlain) => {
    playing = play(root, pageNow(), {
      ...{ skin: bones, isPlain, checks: watch((what) => app.said.push(what)) },
      onDrawn: (isDrawn) => app.drawn.push(isDrawn ? "engine" : "browser"),
    });
  },
  set: (change) => {
    state = { ...state, ...change };
    playing?.show(pageNow());
  },
  state: () => state,
  drawn: [],
  said: [],
};
Object.assign(window, { app });
