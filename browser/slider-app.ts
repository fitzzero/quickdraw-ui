// The app for slider.spec.ts: how loud a room is, how fast something runs, which has no number at first, a light for each lamp in a list,
// and one more slider each in a menu and in a dialog. It says to a test what code has heard, and changes what a test wants to be changed.
import { type Change, change as changeTree } from "@fitzzero/quickdraw-ui/bones";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import {
  button,
  column,
  drawing,
  each,
  fill,
  type Fill,
  row,
  screen,
  slider,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const House = drawing({
  Room: screen({
    Bar: row.high(60)({ More: button("More"), Ask: button("Ask"), Now: text, Fast: text }),
    "Loud label": text("Loudness").for("Loud"),
    Loud: slider,
    "Loud mistake": text("That's too loud.").for("Loud").onlyIn("wrong"),
    Speed: slider,
    Lamps: column.rest.scrolls({
      Lamp: row.many.to("Room")({ Name: text.wide(70), Light: slider.rest }),
    }),
    Menu: column.wide(200).over("Room").below("More")({ Bass: slider, Last: button("Last") }),
    Sure: column.wide(300).over("Room").at("middle")({ Treble: slider, Done: button("Done") }),
  }),
});
/**
 * Somebody has changed the drawing while its page is open: one slider is higher now, or those of the lamps have become fields. The name
 * shares the rest with such a field, and only then that stands in a box of its own, as a slider does.
 */
const changed = (...all: readonly Change[]): typeof House => {
  const { tree, wrong } = changeTree(House, all);
  if (wrong.length > 0) {
    throw new Error(wrong.map(({ what }) => what).join("\n"));
  }
  return tree as unknown as typeof House;
};
const DRAWINGS = {
  first: House,
  higher: changed({ do: "set", box: "Room.Loud", facts: { high: 60 } }),
  typed: changed(
    { do: "set", box: "Room.Lamps.Lamp.Light", facts: { kind: "field" } },
    { do: "set", box: "Room.Lamps.Lamp.Name", facts: { rest: true }, not: ["wide"] },
  ),
} as const;

export interface State {
  readonly drawing: keyof typeof DRAWINGS;
  readonly loud: number | null;
  /** Where the knob is while somebody pulls it. */
  readonly now: number | null;
  readonly speed: number | null;
  /** The same for the speed. */
  readonly pulled: number | null;
  readonly least: number;
  readonly most: number;
  readonly step: number;
  /**
   * What code does with what somebody chooses: it takes that, or leaves it as it is, or nobody can choose while a server thinks. Or it
   * closes the dialog with the slider in it, or fails.
   */
  readonly does: "take" | "refuse" | "wait" | "forget" | "close" | "fail";
  readonly wrong: string | boolean;
  readonly lamps: readonly Lamp[];
  readonly open: "menu" | "dialog" | null;
  /** Code turns it off, or takes the number, as soon as the knob gets there. */
  readonly offAt: number | null;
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
const heard: string[] = [];
const said: string[] = [];
let answers: (() => void)[] = [];
const hear = (what: string): void => {
  heard.push(what);
};

interface Lamp {
  readonly id: string;
  readonly light: number;
}
const LampRow = ({ id, light }: Lamp, set: Setter<State>): Fill<typeof House, "Lamp"> => ({
  onPress: () => hear(`pressed ${id}`),
  Name: id,
  Light: {
    value: light,
    says: `Light of ${id}`,
    onChoose: (next) => {
      hear(`${id} ${next}`);
      const change = (one: Lamp): Lamp => (one.id === id ? { id, light: next } : one);
      set(({ lamps }) => ({ lamps: lamps.map(change) }));
    },
  },
});

/** The same lamp once somebody types there. Nobody has done that yet. */
const TypedRow = ({ id }: Lamp): Fill<typeof House, "Lamp"> =>
  ({
    ...{ onPress: () => hear(`pressed ${id}`), Name: id },
    Light: { value: "", says: `Light of ${id}`, onType: hear },
  }) as never;

const room: Screen<State> = {
  start: () => ({
    ...{ drawing: "first", loud: 30, now: null, speed: null, pulled: null },
    ...{ least: 0, most: 100, step: 5 },
    ...{ does: "take", wrong: false, open: null, offAt: null },
    lamps: Array.from({ length: 20 }, (_, k) => ({ id: `Lamp ${k + 1}`, light: (k * 10) % 110 })),
  }),
  show: (state, set) => {
    const { drawing: which, loud, now, speed, pulled, does, wrong, lamps, open, offAt } = state;
    const { least, most, step } = state;
    const choose = (what: "loud" | "speed") => (next: number) => {
      hear(`${what} ${next}`);
      if (does === "fail") {
        throw new Error("Nobody can store that");
      }
      const [isWaiting, isTaken] = [does === "wait", does === "take" || does === "wait"];
      set(() => ({
        ...(isTaken && { [what]: next }),
        ...(isWaiting && { does: "forget" as const }),
      }));
      if (isWaiting) {
        answers.push(() => set(() => ({ does: "take" })));
      }
    };
    const onClose = (): void => {
      hear("closed");
      set(() => ({ open: null }));
    };
    const isOff = does === "forget";
    return fill(DRAWINGS[which], "Room", {
      More: () => set(() => ({ open: open === "menu" ? null : "menu" })),
      Ask: () => set(() => ({ open: "dialog" })),
      Now: `${now ?? loud ?? "no"} %`,
      Fast: `${pulled ?? speed ?? "no"} km/h`,
      Loud: {
        ...{ value: loud, least, most, step, wrong },
        onChoose: isOff ? null : choose("loud"),
        onMove: (next) => {
          // What it knows by then shows that this is the function that code gives by now, and no older one.
          hear(next === null ? `over at ${loud}` : `moved ${next}`);
          const isTooFar = next !== null && next === offAt;
          set(() => ({ now: next, ...(isTooFar && { does: "forget" as const }) }));
        },
      },
      Speed: {
        value: speed,
        onChoose: isOff ? null : choose("speed"),
        onMove: (next) => {
          hear(next === null ? `speed over at ${speed}` : `speed at ${next}`);
          set(() => ({ pulled: next }));
        },
      },
      Lamp: each(lamps, which === "typed" ? TypedRow : LampRow, set),
      Menu:
        open === "menu"
          ? {
              Bass: { value: 50, onChoose: (next) => hear(`bass ${next}`) },
              Last: onClose,
              onClose,
            }
          : null,
      Sure:
        open === "dialog"
          ? {
              Treble: {
                value: 50,
                onChoose: (next) => {
                  hear(`treble ${next}`);
                  if (does === "close") {
                    set(() => ({ open: null }));
                  }
                },
                onMove: (next) => hear(next === null ? "treble over" : `treble at ${next}`),
              },
              Done: onClose,
              onClose,
            }
          : null,
    });
  },
};

const root = document.getElementById("app") as HTMLElement;
let setNow: Setter<State> | undefined;
play(
  root,
  {
    ...room,
    // The one that a page gets is the one that a test takes as well.
    show: (state, set) => {
      setNow = set;
      return room.show(state, set);
    },
  },
  {
    ...{ skin: bones, isPlain: root.hasAttribute("data-plain") },
    checks: watch((why) => said.push(why)),
  },
);
const app: App = {
  set: (next) => setNow?.(next),
  heard: () => heard.splice(0),
  said,
  answer: () => {
    const all = answers;
    answers = [];
    all.forEach((then) => then());
  },
};
Object.assign(window, { app });
