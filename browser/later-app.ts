// The app for later.spec.ts: a dinner with a bit of everything on it. The test splits it like a bundler does, and says when the
// script comes that draws. So it says to the window what has happened until then.
import { chart, type ChartView } from "@fitzzero/quickdraw-ui/chart";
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
} from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import night from "../garden/night";
import office from "../garden/office";
import quickdraw from "../garden/quickdraw";

const Dinner = drawing({
  Dinner: screen({
    Question: title("What do we eat?"),
    Dishes: column.high(140).scrolls({
      Dish: row.many.high(44)({
        ...{ Name: text.rest, Votes: text, "Me too": button("Me too"), More: button("⋯") },
      }),
    }),
    History: picture.high(200),
    Names: row.high(24)({ Lane: button.many.placed, Mark: text.many.placed }),
    Write: row({ Idea: field("Something else?").rest, Add: button("Add") }),
    Menu: column.wide(160).over("Dinner").below("More")({ Remove: button("Remove") }),
    Sure: column.over("Dinner").at("middle")({ Really: title("Really?"), Yes: button("Yes") }),
    Note: text.over("Dinner").at("bottom right"),
  }),
});
interface Dish {
  readonly id: number;
  readonly name: string;
  readonly votes: number;
}
export interface State {
  readonly dishes: readonly Dish[];
  readonly idea: string;
  /** For which dish the menu is open. */
  readonly open: number | null;
  readonly isAsking: boolean;
  readonly note: string | null;
  readonly view: ChartView;
}
const LOOKS = { bones: withoutNames(bones), night, office, quickdraw };
export type Look = keyof typeof LOOKS;
/** What the window has of it. */
export interface App {
  readonly play: (how: { readonly isPlain?: boolean; readonly look?: Look }) => void;
  readonly set: Setter<State>;
  readonly now: () => State;
  readonly wear: (look: Look) => void;
  readonly setPlain: (isPlain: boolean) => void;
  readonly close: () => void;
  /** Who has begun to draw the page, one after the other. */
  readonly drawn: string[];
  /** What nobody has caught. */
  readonly failed: string[];
}

const NAMES = ["Soup", "Bread", "Cake", "Salad", "Rice", "Beans"];
const LANES = ["Kitchen", "Oven"].map((name, n) => ({
  ...{ id: name, name, kind: name },
  of: Array.from({ length: 48 }, (_, k) => 3 + n + 2 * Math.sin(k / (5 + n))),
}));
let state: State;
let set: App["set"] = () => undefined;
const vote = ({ dishes }: State, id: number): Partial<State> => ({
  dishes: dishes
    .map((dish) => (dish.id === id ? { ...dish, votes: dish.votes + 1 } : dish))
    .sort((one, other) => other.votes - one.votes),
});
const add = ({ dishes, idea }: State): Partial<State> => ({
  dishes: idea ? [...dishes, { id: dishes.length, name: idea, votes: 0 }] : dishes,
  idea: "",
});
const dinner: Screen<State> = {
  start: () => ({
    dishes: NAMES.map((name, id) => ({ id, name, votes: 9 - id })),
    ...{ idea: "", open: null, isAsking: false, note: null, view: {} },
  }),
  show: (now, change) => {
    [state, set] = [now, change];
    const { dishes, idea, open, isAsking, note, view } = now;
    const history = chart({
      ...{ says: "Power of the kitchen", lanes: LANES, most: 12, unit: "kW", from: 0, step: 1800 },
      ...{ view, onView: (next) => set(() => ({ view: next })) },
    });
    const close = (): void => set(() => ({ open: null, isAsking: false }));
    return fill(Dinner, "Dinner", {
      Dish: each(dishes, ({ id, name, votes }) => ({
        ...{ Name: name, Votes: `${votes}`, "Me too": () => set((old) => vote(old, id)) },
        More: { onPress: () => set(() => ({ open: id })), called: `Options for ${name}` },
      })),
      ...{ History: history, Lane: history.names, Mark: history.marks },
      Idea: {
        value: idea,
        onType: (words) => set(() => ({ idea: words })),
        onEnter: () => set(add),
      },
      Add: () => set(add),
      Menu:
        open === null
          ? null
          : { Remove: () => set(() => ({ open: null, isAsking: true })), onClose: close },
      Sure: isAsking ? { Yes: close, onClose: close } : null,
      Note: note,
    });
  },
};

const root = document.getElementById("app") as HTMLElement;
let playing: Playing | undefined;
const app: App = {
  play: ({ isPlain, look = "bones" }) => {
    playing = play(root, dinner, {
      ...{ skin: LOOKS[look], isPlain },
      onDrawn: (isDrawn) => app.drawn.push(isDrawn ? "engine" : "browser"),
    });
  },
  set: (change) => set(change),
  now: () => state,
  wear: (look) => playing?.wear(LOOKS[look]),
  setPlain: (isPlain) => playing?.setPlain(isPlain),
  close: () => playing?.close(),
  drawn: [],
  failed: [],
};
window.addEventListener("error", ({ message }) => app.failed.push(message));
window.addEventListener("unhandledrejection", ({ reason }) => app.failed.push(String(reason)));
Object.assign(window, { app });
