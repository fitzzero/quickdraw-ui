import { asLook, dress, type WholeLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";

/** Whatever changes its color here takes its time for that. */
function gliding(skin: Skin, name: string): WholeLook {
  const look = asLook(withoutNames(skin));
  return {
    ...look,
    name,
    kinds: {
      ...look.kinds,
      link: { ...look.kinds.link, press: { fill: 0x9a341240, ms: 300 } },
      button: { ...look.kinds.button, press: { fill: 0x9a341240, ms: 300 } },
      toggle: {
        ...look.kinds.toggle,
        press: { fill: 0x9a341240, ms: 300 },
        on: { fill: 0x9a3412ff, edge: 0xffffffff },
      },
    },
  };
}
export const kitchen = dress(Drawing, gliding(bones, "Kitchen"));
/** What somebody can choose in their browser. All colors in it are others, and its titles are larger. */
const dark = gliding(inDark(bones), "Cellar");
export const cellar = dress(Drawing, {
  ...dark,
  kinds: { ...dark.kinds, title: { words: { size: 32, weight: 700, line: 44 } } },
});
