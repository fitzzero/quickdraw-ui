// The app for seats.spec.ts: names that go along with points in a scene, and a clock that stands somewhere else in it.
import {
  button,
  column,
  drawing,
  each,
  fill,
  picture,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Point, type SketchRoom, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Home: screen({
    Head: row.high(48)({ First: button("First").rest, Last: button("Last") }),
    Scene: picture.rest,
    Names: row({ Name: button.many.placed }),
    Clock: column.wide(90).placed({ Hour: text("12:00").example, Stop: button("Stop") }),
  }),
});
export interface State {
  /** How many of them there are. */
  readonly count: number;
  /** So far the scene has turned. */
  readonly turn: number;
  /** These have no place. */
  readonly without: readonly number[];
  /** One sees only so much of this one. */
  readonly pale: number | undefined;
  /** The words of this one are red, and so are those of the clock. */
  readonly red: number | undefined;
  readonly hasScene: boolean;
  /** The clock has a place. */
  readonly hasClock: boolean;
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  readonly pressed: string[];
  /** Where the scene wants the middle of each name, in the window. */
  readonly wanted: Record<string, Point>;
  /** What stands in `sizeOf` for the first of them. */
  readonly sizes: unknown[];
}
const [pressed, sizes, wanted]: [string[], unknown[], Record<string, Point>] = [[], [], {}];
const nameOf = (id: number): string => `Name ${id}`;
const RED = 0xe00000ff;
/** On a spiral, and all of them turn around its middle. */
const spotOf = (id: number, { turn }: State, { wide, high }: SketchRoom): Point => {
  const [angle, far] = [id * 2.4 + turn, 0.1 + 0.36 * Math.sqrt((id + 0.5) / 80)];
  return [wide * (0.5 + far * Math.cos(angle) * 1.1), high * (0.5 + far * Math.sin(angle) * 1.2)];
};
const sceneOf = (state: State): Sketch =>
  sketch(
    "Names around a clock",
    (pen, room) => {
      const { left, top } = (
        document.querySelector("[aria-label='Names around a clock']") as Element
      ).getBoundingClientRect();
      for (const name of Object.keys(wanted)) {
        delete wanted[name];
      }
      sizes.splice(0, sizes.length, room.sizeOf("Name", 0));
      for (let id = 0; id < state.count; id++) {
        const at = spotOf(id, state, room);
        pen.beam([room.wide / 2, room.high / 2], at, { ink: 0x9999aaff, thick: 1 });
        if (!state.without.includes(id)) {
          const ink = id === state.red ? RED : undefined;
          room.place("Name", at, { id, much: id === state.pale ? 0.3 : 1, ink });
          wanted[nameOf(id)] = [left + at[0], top + at[1]];
        }
      }
      if (state.hasClock) {
        room.place("Clock", [room.wide / 2, room.high - 4], { from: "bottom middle" });
      }
    },
    { key: JSON.stringify(state) },
  );
let set: App["set"] = () => undefined;
const plain = withoutNames(bones);
/** A name is white around its words, so a photo says where it is. */
const skin = { ...plain, placed: { ...plain.placed, fill: 0xffffffff } };
const playing = play(
  document.getElementById("app") as HTMLElement,
  {
    start: (): State => ({
      ...{ count: 40, turn: 0, without: [], pale: undefined, hasScene: true, hasClock: true },
      red: undefined,
    }),
    show: (state, change) => {
      set = change;
      return fill(Page, "Home", {
        First: () => pressed.push("First"),
        Last: () => pressed.push("Last"),
        Scene: state.hasScene ? sceneOf(state) : undefined,
        Name: each(
          Array.from({ length: state.count }, (_, id) => id),
          (id) => ({
            ...{ says: nameOf(id), onPress: () => pressed.push(nameOf(id)) },
          }),
        ),
        Hour: "12:30",
        Stop: () => pressed.push("Stop"),
      });
    },
  },
  {
    skin,
    isPlain: document.getElementById("app")?.dataset["plain"] !== undefined,
  },
);
const app: App = { playing, pressed, wanted, sizes, set: (change) => set(change) };
Object.assign(window, { app });
