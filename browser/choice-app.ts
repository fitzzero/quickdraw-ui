// The app for choice.spec.ts: an order with a size, some shirts in a list with a fit each, a color that one can take back, and a role in a
// dialog and in a menu. It says to a test what code has heard, and changes what a test wants to be changed.
import {
  button,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Fill,
  type Option,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import { change } from "@fitzzero/quickdraw-ui/bones";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { watch } from "@fitzzero/quickdraw-ui/checks";

const Shop = drawing({
  Order: screen({
    Bar: row.high(60)({ More: button("More"), Ask: button("Ask"), Name: field("Your name").rest }),
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    "Size mistake": text("None of these is left").for("Size").onlyIn("wrong"),
    Shirts: column.rest.scrolls({
      Shirt: row.many.to("Order")({
        Who: text.rest,
        "Fit label": text("Ada's fit").example.for("Fit"),
        Fit: choice("Fit").wide(160),
      }),
    }),
    Foot: row({
      "Color label": text("Color").for("Color"),
      Color: choice("Any").rest,
      Back: button("Take it back").onlyIn("chosen"),
    }),
    Menu: column.wide(200).over("Order").below("More")({
      Sort: choice("Sort by"),
      Last: button("Last"),
    }),
    Sure: column.over("Order").at("middle")({ Role: choice("Role"), Done: button("Done") }),
  }),
});
/** Somebody has changed the drawing while its page is open. */
const { tree: Changed } = change(Shop, [
  { do: "set", box: "Order.Size", facts: { high: 60 } },
]) as unknown as { readonly tree: typeof Shop };
type Id = string | number;
export interface State {
  readonly isChanged: boolean;
  readonly size: Id | null;
  readonly options: readonly Option[] | undefined;
  /** What code does with what somebody chooses: it takes that, or leaves it as it is, or nobody can choose while a server thinks. */
  readonly does: "take" | "refuse" | "wait" | "forget";
  readonly wrong: string | boolean;
  readonly shirts: readonly string[];
  readonly fits: Readonly<Record<string, Id>>;
  /** What there is for each of them. */
  readonly fittings: readonly Option[];
  readonly open: "menu" | "dialog" | null;
  readonly role: Id | null;
  readonly color: string | null;
  readonly name: string;
}
export interface App {
  readonly set: Setter<State>;
  /** All that code has heard since the last time that somebody asked. */
  readonly heard: () => readonly string[];
  /** What `watch` has said. */
  readonly said: readonly string[];
  /** What a server that somebody waits for says at last. */
  readonly answer: () => void;
}
export const SIZES = [
  { id: "s", says: "Small" },
  { id: "m", says: "Medium" },
  { id: "l", says: "Large" },
] as const;
const ROLES = ["Captain", "Cook", "Mate"] as const;

const heard: string[] = [];
const said: string[] = [];
let answers: (() => void)[] = [];
const hear = (what: string): void => {
  heard.push(what);
};
/** Whoever writes JSON tells a text from a number. */
const write = (what: string, id: Id): void => hear(`${what} ${JSON.stringify(id)}`);

const ShirtRow = (
  who: string,
  { fits, fittings, set }: Pick<State, "fits" | "fittings"> & { readonly set: Setter<State> },
): Fill<typeof Shop, "Shirt"> => ({
  onPress: () => hear(`pressed ${who}`),
  Who: who,
  "Fit label": `${who}'s fit`,
  Fit: {
    value: fits[who] ?? null,
    options: fittings,
    onChoose: (fit: Id) => {
      write(who, fit);
      set((now) => ({ fits: { ...now.fits, [who]: fit } }));
    },
  },
});
const order: Screen<State> = {
  start: () => ({
    ...{ size: null, options: SIZES, does: "take", wrong: false, open: null, role: null, name: "" },
    ...{ color: null, isChanged: false },
    ...{ shirts: ["Ada", "Ben", "Cleo"], fits: { Cleo: "Wide" }, fittings: ["Slim", "Wide", 46] },
  }),
  show: ({ size, options, does, wrong, shirts, open, role, color, name, ...more }, set) => {
    const choose = (next: Id): void => {
      write("size", next);
      if (does === "take" || does === "wait") {
        set(() => ({ size: next, ...(does === "wait" && { does: "forget" as const }) }));
      }
      if (does === "wait") {
        answers.push(() => set(() => ({ does: "take" })));
      }
    };
    const roles = (what: string) => ({
      ...{ value: role, options: ROLES },
      onChoose: (next: (typeof ROLES)[number]) => {
        write(what, next);
        set(() => ({ role: next }));
      },
    });
    const onClose = (): void => {
      hear("closed");
      set(() => ({ open: null }));
    };
    return fill(more.isChanged ? Changed : Shop, "Order", {
      More: () => set((now) => ({ open: now.open === "menu" ? null : "menu" })),
      Ask: () => set(() => ({ open: "dialog" })),
      Name: {
        value: name,
        onType: (words) => set(() => ({ name: words })),
        onLeave: () => hear("left"),
      },
      Size: { value: size, options, wrong, onChoose: does === "forget" ? null : choose },
      Shirt: each(shirts, ShirtRow, { fits: more.fits, fittings: more.fittings, set }),
      Foot: color === null ? null : "chosen",
      Color: {
        ...{ value: color, options: ["Red", "Blue"] },
        onChoose: (next: string) => set(() => ({ color: next })),
      },
      Back: () => set(() => ({ color: null })),
      Menu: open === "menu" ? { Sort: roles("sort"), Last: () => hear("last"), onClose } : null,
      Sure: open === "dialog" ? { Role: roles("role"), Done: onClose, onClose } : null,
    });
  },
};

const root = document.getElementById("app") as HTMLElement;
let set: Setter<State> | undefined;
play(
  root,
  {
    ...order,
    // The one that a page gets is the one that a test takes as well.
    show: (state, setter) => {
      set = setter;
      return order.show(state, setter);
    },
  },
  {
    ...{ skin: bones, isPlain: root.hasAttribute("data-plain") },
    checks: watch((what) => said.push(what)),
  },
);
const app: App = {
  set: (next) => set?.(next),
  heard: () => heard.splice(0),
  said,
  answer: () => {
    const all = answers;
    answers = [];
    for (const one of all) {
      one();
    }
  },
};
Object.assign(window, { app });
