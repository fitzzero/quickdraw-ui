// The app for slider-picture.spec.ts: sliders at their ends and in between, without a number, with something wrong, and some that nobody can
// use, in the bones, in every look of the garden, and in a look that says something about them itself.
import { drawing, fill, type Filled, row, screen, slider, text } from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { type Contrast, switchesIn } from "../demo/garden/contrast";

const Page = drawing({
  Sound: screen({
    "Loud label": text("Loudness").for("Loud"),
    Loud: slider,
    "Loud mistake": text("That's too loud.").for("Loud").onlyIn("wrong"),
    Bass: row({ Less: text("Less"), Low: slider.rest, More: text("More") }),
    Small: row({ Treble: slider, Mid: slider.wide(90) }),
    Balance: slider.wide(240).high(60),
    Speed: slider,
    Light: slider,
    Stopped: slider.disabled,
    Never: slider.disabled,
  }),
});

const { dark: night, ...base } = asLook(withoutNames(bones));
if (!night) {
  throw new Error("The bones have a dark side");
}
/** Its line has room at both ends, and no edge. And each state has colors of its own, so that one sees which one it is. */
const own = dress(Page, {
  ...base,
  name: "Own",
  kinds: {
    ...base.kinds,
    slider: {
      ...{ pad: [0, 14], high: 48, line: 0, fill: 0x7d879dff },
      hover: { fill: 0x5f6a84ff },
      press: { fill: 0xb0702fff },
      on: { fill: 0x3b6fd4ff, edge: 0x1d3f86ff },
      off: { fill: 0xeceef3ff, edge: 0xb9becaff },
      wrong: { edge: 0xb3261eff },
    },
  },
  dark: {
    ...night,
    kinds: {
      ...night.kinds,
      slider: {
        ...{ fill: 0x7d879dff, edge: 0x7d879dff },
        hover: { fill: 0x97a1b6ff },
        press: { fill: 0xd9a066ff },
        on: { fill: 0x8fb2f5ff, edge: 0xc9dbffff },
        off: { fill: 0x2d313bff, edge: 0x4a5060ff },
        wrong: { edge: 0xff9d94ff },
      },
    },
  },
});

export interface State {
  readonly isWrong: boolean;
  readonly isFull: boolean;
}
export interface App {
  readonly show: (state: State) => void;
  readonly setPlain: (isPlain: boolean) => void;
  readonly wear: (look: string, light: "light" | "dark") => Promise<void>;
  /** How well one sees each of them on this picture. */
  readonly seen: (picture: string) => Promise<readonly Contrast[]>;
}
const nothing = (): void => undefined;
const pageFor = ({ isWrong: wrong, isFull }: State): Filled =>
  fill(Page, "Sound", {
    Loud: { value: isFull ? 30 : 0, onChoose: nothing, wrong },
    Low: { value: isFull ? 7 : 3, least: 1, most: 7, onChoose: nothing },
    Treble: { value: isFull ? 0.7 : 0.1, least: 0, most: 1, step: 0.1, onChoose: nothing },
    Mid: { value: isFull ? 50 : null, onChoose: nothing },
    // No step leads to that one, so it's at the nearest one.
    Balance: { value: isFull ? -33 : 12, least: -50, most: 50, step: 5, onChoose: nothing, wrong },
    Speed: { value: null, onChoose: nothing, wrong },
    Light: { value: isFull ? 100 : 64, onChoose: null, wrong },
    Stopped: { value: isFull ? 100 : 50, onChoose: null },
  });

const root = document.getElementById("app") as HTMLElement;
const playing = play(root, pageFor({ isWrong: false, isFull: false }), {
  skin: withoutNames(inLight(bones)),
});
const lookOf = async (look: string): Promise<Skin> =>
  look === "bones"
    ? withoutNames(bones)
    : look === "own"
      ? own
      : ((await import(`../garden/${look}.ts`)) as { default: Skin }).default;
function withoutDots({ paper, ...skin }: Skin): Skin {
  const { behind, ...others } = paper;
  const { dots: _dots, ...ground } = behind ?? { fill: 0 };
  return { ...skin, paper: { ...others, ...(behind && { behind: ground }) } };
}
const app: App = {
  show: (state) => playing.show(pageFor(state)),
  setPlain: (isPlain) => playing.setPlain(isPlain),
  seen: (picture) => switchesIn(root, picture),
  wear: async (look, light) => {
    const skin = await lookOf(look);
    playing.wear(withoutDots(light === "dark" ? inDark(skin) : inLight(skin)));
  },
};
Object.assign(window, { app });
