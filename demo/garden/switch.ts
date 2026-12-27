// The switch between the looks. It's a small drawing of its own, and it wears the same look as the page above it.
// Only its sizes are from here. So it has the same bones in each of them, too.
import {
  button,
  drawing,
  each,
  fill,
  type Fill,
  type Filled,
  row,
  screen,
} from "@fitzzero/quickdraw-ui/draw";
import type { Skin } from "@fitzzero/quickdraw-ui/skin";

const Switch = drawing({
  Switch: screen.wide(390).high(72)({ Looks: row.at("middle")({ Look: button.many }) }),
});

interface Choice {
  readonly names: readonly string[];
  /** The number of the one that the page has on. */
  readonly at: number;
  readonly wear: (at: number) => void;
}
const LookRow = (name: string, { names, at, wear }: Choice): Fill<typeof Switch, "Look"> => ({
  onPress: () => wear(names.indexOf(name)),
  says: name,
  on: names[at] === name,
});
export const switchTo = (choice: Choice): Filled =>
  fill(Switch, "Switch", { Look: each(choice.names, LookRow, choice) });

const NOTHING = { fill: 0, edge: 0 } as const;
const NONE = { ...NOTHING, shadow: "none", glow: "none" } as const;
/** The same look for the switch. It lies on what the page ends with, looks like whatever lies over a page, and what
 * isn't chosen in it is as quiet as a link. */
export function forSwitch({ boxes: _boxes, ...skin }: Skin): Skin {
  const { paper, kinds, over } = skin;
  const { button: one, link } = kinds;
  const { fill: end = paper.ground } = paper.behind ?? {};
  const ground = typeof end === "number" ? end : end.to;
  return {
    ...skin,
    paper: { ...paper, ground, behind: { fill: ground } },
    kinds: { ...kinds, screen: { pad: 0 } },
    boxes: {
      "Switch.Looks": { ...over, pad: 6, gap: 4, round: 28 },
      "Switch.Looks.Look": {
        ...{ ...link, ...NOTHING, pad: [8, 18], high: 44, round: 22, middle: true },
        ...{ words: one?.words ?? {}, ...(one?.on && { on: one.on }) },
        more: { ...NONE, ...link?.more, ...(one?.more?.on && { on: one.more.on }) },
      },
    },
  };
}
