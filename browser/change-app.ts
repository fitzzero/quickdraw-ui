// The app for change-picture.spec.ts: a page full of words, as somebody has it on a phone, in a dark look and in a bright one.
import {
  button,
  column,
  drawing,
  each,
  fill,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress, type WholeLook } from "@fitzzero/quickdraw-ui/flesh";
import {
  bones,
  inDark,
  inLight,
  larger,
  type Skin,
  withoutNames,
} from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

/** The large one has the colors of the bright one, and larger letters. */
export type Look = "dark" | "bright" | "large";
/** What the window has of it. */
export interface App {
  /** With `from`, that's the point of the window from which it comes as a wave. */
  readonly wear: (look: Look, from?: readonly [x: number, y: number]) => void;
  readonly setPlain: (isPlain: boolean) => void;
}

const Page = drawing({
  Home: screen({
    Head: row({ Name: title("What we said").rest, New: button("New").wide(64) }),
    Lines: column.rest.scrolls({ Line: column.many({ Who: text, What: text }) }),
  }),
});
const [NIGHT, DAY] = [0x101218ff, 0xf6f4eeff];
const lookOf = (skin: Skin, ground: number, more: Partial<WholeLook>): Skin => {
  const start = asLook(withoutNames(skin));
  return dress(Page, {
    ...{ ...start, ...more, behind: { fill: ground } },
    paper: { ...start.paper, depths: [0] },
    // So high, its word begins on a whole pixel of any screen.
    kinds: {
      ...start.kinds,
      button: { ...start.kinds.button, high: 40, words: { size: 15, line: 20 } },
    },
  });
};
const WORDS = { font: "sans-serif", weight: 400 } as const;
/** Everything stands elsewhere in the other one, and no line of words can be used for both. */
const [dark, bright] = [
  lookOf(inDark(bones), NIGHT, {
    ...{ name: "Dark", words: { ...WORDS, size: 15, line: 20 } },
    many: { pad: [2, 8], gap: 0, fill: 0x20242eff },
    boxes: { Lines: { pad: 6, gap: 4 } },
  }),
  lookOf(inLight(bones), DAY, {
    ...{ name: "Bright", words: { ...WORDS, size: 16, line: 21 } },
    many: { pad: [3, 6], gap: 0, fill: 0xffffffff, round: 10 },
    boxes: { Lines: { pad: 6, gap: 2 } },
  }),
];
const LOOKS: Readonly<Record<Look, Skin>> = { dark, bright, large: larger(bright, 1.25) };
const FOOD = ["pancakes", "soup", "dumplings", "noodles", "bread", "curry", "salad"];
const sentence = (k: number): string =>
  Array.from(
    { length: 12 },
    (_, n) => `${FOOD[(k * (n + 2) + n) % 7]} at ${(k * 7 + n) % 24}`,
  ).join(", ");
const numbers = Array.from({ length: 80 }, (_, k) => k);
const root = document.getElementById("app") as HTMLElement;
const page = fill(Page, "Home", {
  New: () => undefined,
  Line: each(numbers, (k) => ({ Who: `Person ${k + 1}`, What: sentence(k) })),
});
const playing = play(root, page, { skin: LOOKS.dark });
const app: App = {
  wear: (look, from) => playing.wear(LOOKS[look], { from }),
  setPlain: (isPlain) => playing.setPlain(isPlain),
};
Object.assign(window, app);
