// The app for ticks.spec.ts: things to pack, each with a switch and a field. What is packed goes to the end of the list, or
// to its beginning.
import {
  drawing,
  each,
  field,
  fill,
  row,
  screen,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Trip = drawing({
  Home: screen.scrolls({
    Heading: title("To pack"),
    Thing: row.many({ Packed: toggle("Packed"), Note: field("Note").rest }),
  }),
});
interface Thing {
  readonly id: number;
  readonly isPacked: boolean;
  readonly note: string;
}
interface State {
  readonly things: readonly Thing[];
}
/** What the window has of it. */
export interface App {
  /** Where a packed thing goes. */
  goesTo: "end" | "beginning";
  /** So many milliseconds a server takes for it. Without that, it's there at once. */
  after: number | undefined;
  /** Somebody else packs this one. */
  readonly pack: (id: number) => void;
}
let set: Setter<State> = () => undefined;
/** Whatever somebody does with a thing also puts it elsewhere. */
const change = (id: number, more: Partial<Thing>): void =>
  set(({ things }) => {
    const others = things.filter((one) => one.id !== id);
    const own = things.filter((one) => one.id === id).map((one) => ({ ...one, ...more }));
    return { things: app.goesTo === "end" ? [...others, ...own] : [...own, ...others] };
  });
const app: App = {
  ...{ goesTo: "end", after: undefined },
  pack: (id) => change(id, { isPacked: true }),
};
const own: Screen<State> = {
  start: () => ({
    things: Array.from({ length: 40 }, (_, id) => ({ id, isPacked: false, note: `Thing ${id}` })),
  }),
  follow: (setter) => {
    set = setter;
    return () => undefined;
  },
  show: ({ things }) =>
    fill(Trip, "Home", {
      Thing: each(things, ({ id, isPacked, note }) => ({
        Packed: {
          on: isPacked,
          onToggle: (now: boolean) => {
            const does = (): void => change(id, { isPacked: now });
            if (app.after === undefined) {
              does();
            } else {
              setTimeout(does, app.after);
            }
          },
        },
        Note: { value: note, onType: (now: string) => change(id, { note: now }) },
      })),
    }),
};
const root = document.getElementById("app") as HTMLElement;
play(root, own, { skin: bones, isPlain: root.hasAttribute("data-plain") });
Object.assign(window, { app });
