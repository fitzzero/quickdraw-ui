// The app for charts.spec.ts and charts-picture.spec.ts: one chart whose place code keeps, or that keeps it by itself.
import { chart, type ChartOptions, type Lane, type ChartView } from "@fitzzero/quickdraw-ui/chart";
import {
  button,
  column,
  drawing,
  fill,
  picture,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import night from "../garden/night";

const Page = drawing({
  Home: screen.scrolls({
    Head: row.high(44)({ First: button("First").rest, Last: button("Last") }),
    History: picture.high(380),
    Words: row.high(24)({ Lane: button.many.placed, Mark: text.many.placed }),
    Below: column.high(700).onlyIn("long")({ Much: text("Much more") }),
  }),
});
export interface State {
  readonly path: readonly string[];
  readonly view: ChartView;
  /** The chart remembers by itself where somebody is. */
  readonly isFree: boolean;
  readonly isLong: boolean;
  readonly hasWords: boolean;
  /** Without it, code gives nothing to the box of the chart. */
  readonly hasChart: boolean;
  readonly depth: "each" | "days";
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  readonly now: () => State;
  /** Whatever else somebody has done, in this order. */
  readonly pressed: string[];
}
const NAMES = ["Cranes", "Boats", "Shops", "Rest"];
/** So long are its values, so there's one every five minutes for a day. */
const COUNT = 289;
const wave = (n: number, by: number): readonly number[] =>
  Array.from({ length: COUNT }, (_, k) => {
    const [base, high] = [1 + (n % 3), 2.5 + ((n * 7) % 4)];
    return base + high * Math.sin(k / (19 + n * 5) + n * 2.1 + by) ** 2;
  });
const PARTS: Readonly<Record<string, readonly Lane[]>> = Object.fromEntries(
  NAMES.map((name, n) => [
    name,
    [0, 1, 2].map((k) => ({
      id: `${name} ${k}`,
      name: `${name} ${k}`,
      kind: name,
      of: wave(n, k),
    })),
  ]),
);
const added = (all: readonly Lane[]): readonly number[] =>
  Array.from({ length: COUNT }, (_, k) => all.reduce((sum, { of }) => sum + (of[k] ?? 0), 0));
const LANES: readonly Lane[] = NAMES.map((name) => ({
  ...{ id: name, name, kind: name, of: added(PARTS[name] ?? []) },
}));

let state: State = {
  ...{ path: [], view: {}, isFree: false, isLong: false, hasWords: true, hasChart: true },
  depth: "each",
};
const pressed: string[] = [];
let set: App["set"] = () => undefined;
const givenIn = ({ path, view, isFree, depth }: State): ChartOptions => ({
  ...{ says: "Power of a day", most: 90, unit: "kW", from: 0, step: 300, depth },
  ...{ path, lanes: PARTS[path[0] ?? ""] ?? LANES },
  ...(!isFree && {
    ...{ view, onView: (next: ChartView) => set(() => ({ view: next })) },
    onOpen: (id) => {
      pressed.push(`open ${id}`);
      if (path.length === 0) {
        set(() => ({ path: [String(id)], view: { ...view, chosen: undefined } }));
      }
    },
    onBack: () => {
      pressed.push("back");
      set(() => ({ path: [], view: {} }));
    },
  }),
});
const root = document.getElementById("app") as HTMLElement;
const looks: Record<string, Skin> = { bones: withoutNames(bones), night };
const playing = play(
  root,
  {
    start: () => state,
    show: (now, change) => {
      [state, set] = [now, change];
      const history = chart(givenIn(now));
      const [names, marks] = [history.names, history.marks];
      return fill(Page, "Home", {
        ...{ is: now.isLong ? "long" : null, ...(now.hasChart && { History: history }) },
        First: () => pressed.push("First"),
        Last: history.turn,
        Lane: { ...names, items: now.hasWords ? names.items : [] },
        Mark: { ...marks, items: now.hasWords ? marks.items : [] },
      });
    },
  },
  {
    skin: looks[root.dataset["look"] ?? "bones"] ?? bones,
    isPlain: root.dataset["plain"] !== undefined,
  },
);
// Whoever presses a key somewhere else than in the chart means the page.
document.addEventListener("keydown", ({ key }) => pressed.push(key));
const app: App = { playing, pressed, now: () => state, set: (change) => set(change) };
Object.assign(window, { app, wear: (look: string) => playing.wear(looks[look] ?? bones) });
