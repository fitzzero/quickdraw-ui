// The app for open-choice-picture.spec.ts: open single choices, multi-choices, segmented bars and ticks in every state,
// in the bones, in every look of the garden, and in a look that dresses Booking.View.Option as a segmented bar.
import {
  choice,
  column,
  drawing,
  fill,
  type Filled,
  row,
  screen,
  text,
  tick,
} from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Booking: screen({
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Small", "Medium", "Large").row,
    "Size mistake": text("None of these is left.").for("Size").onlyIn("wrong"),
    View: choice("Day", "Week", "Month").row,
    "Extras label": text("Extras").for("Extras"),
    Extras: choice("Breakfast", "Parking", "Late arrival").column.several,
    "Extras mistake": text("Pick at least one.").for("Extras").onlyIn("wrong"),
    Stopped: choice("One", "Two").row.disabled,
    Checks: column({
      Packed: tick("Packed"),
      Terms: tick("I've read the terms"),
      "Terms mistake": text("Read them first.").for("Terms").onlyIn("wrong"),
      Locked: row({
        Kept: tick("Kept").on.disabled,
        Never: tick("Never").disabled,
      }),
    }),
  }),
});

const base = asLook(withoutNames(bones));
const segmented = dress(Page, {
  ...base,
  name: "Segmented",
  boxes: {
    View: { pad: 3, gap: 2, round: 10, fill: 0xe6e9efff },
    "Booking.View.Option": {
      pad: [6, 14],
      high: 34,
      round: 7,
      middle: true,
      fill: 0,
      ink: 0x3b4252ff,
      hover: { fill: 0xffffff80 },
      on: { fill: 0xffffffff, ink: 0x111827ff, shadow: { far: 1, soft: 3, strong: 0.14 } },
    },
  },
  dark: {
    ...(base.dark as NonNullable<typeof base.dark>),
    boxes: {
      View: { fill: 0x252932ff },
      "Booking.View.Option": {
        fill: 0,
        ink: 0xc9d1d9ff,
        hover: { fill: 0xffffff14 },
        on: { fill: 0x3b4252ff, ink: 0xffffffff },
      },
    },
  },
});

export interface State {
  readonly isWrong: boolean;
  readonly isFull: boolean;
  readonly view?: "day" | "week" | "month";
}
export interface App {
  readonly show: (state: State) => void;
  readonly setPlain: (isPlain: boolean) => void;
  readonly wear: (look: string, light: "light" | "dark") => Promise<void>;
}
const nothing = (): void => undefined;
const SIZES = [
  { id: "s", says: "Small" },
  { id: "m", says: "Medium" },
  { id: "l", says: "Large" },
] as const;
const VIEWS = [
  { id: "day", says: "Day" },
  { id: "week", says: "Week" },
  { id: "month", says: "Month" },
] as const;
const EXTRAS = [
  { id: "b", says: "Breakfast" },
  { id: "p", says: "Parking" },
  { id: "l", says: "Late arrival" },
] as const;

const pageFor = ({ isWrong: wrong, isFull, view = isFull ? "week" : "day" }: State): Filled =>
  fill(Page, "Booking", {
    Size: { value: isFull ? "m" : null, options: SIZES, onChoose: nothing, wrong },
    View: { value: view, options: VIEWS, onChoose: nothing },
    Extras: { value: isFull ? ["b", "l"] : [], options: EXTRAS, onChoose: nothing, wrong },
    Stopped: { value: isFull ? "One" : null, options: ["One", "Two"], onChoose: null },
    Packed: { on: isFull, onToggle: nothing },
    Terms: { on: !isFull, onToggle: nothing, wrong },
  });

const root = document.getElementById("app") as HTMLElement;
const playing = play(root, pageFor({ isWrong: false, isFull: false }), {
  skin: withoutNames(inLight(bones)),
});
const lookOf = async (look: string): Promise<Skin> =>
  look === "bones"
    ? withoutNames(bones)
    : look === "segmented"
      ? segmented
      : ((await import(`../garden/${look}.ts`)) as { default: Skin }).default;
function withoutDots({ paper, ...skin }: Skin): Skin {
  const { behind, ...others } = paper;
  const { dots: _dots, ...ground } = behind ?? { fill: 0 };
  return { ...skin, paper: { ...others, ...(behind && { behind: ground }) } };
}
const app: App = {
  show: (state) => playing.show(pageFor(state)),
  setPlain: (isPlain) => playing.setPlain(isPlain),
  wear: async (look, light) => {
    const skin = await lookOf(look);
    playing.wear(withoutDots(light === "dark" ? inDark(skin) : inLight(skin)));
  },
};
Object.assign(window, { app });
