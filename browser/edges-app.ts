// The app for edges-picture.spec.ts: buttons whose edge has a width and hardly a color, or none.
import { button, column, drawing, fill, row, screen } from "@fitzzero/quickdraw-ui/draw";
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

/**
 * The two buttons share the page, and each ends in the middle of a pixel. Their words don't say how wide they are, because
 * those are as wide as the fonts of a machine make them. And when a box ends between a quarter and a half of a pixel, Firefox
 * lets its fill stand out from behind an edge that one sees through.
 */
const Page = drawing({
  Home: screen({
    Bar: row({ Plain: button("Plain").rest, Off: button("Off").rest }),
    Box: column.high(60),
  }),
});
const nothing = (): void => undefined;
const [FILL, NONE, HALF] = [0xc2410cff, 0, 0x1d4ed880];
/** `none` has no color at all, and through `half` one sees what is below. */
export type Edge = "none" | "half";
const skinWith = (edge: number): Skin => {
  const own = { fill: FILL, edge, ink: 0xffffffff, line: 4, round: 6 };
  const { dark: _dark, ...light } = bones;
  const { kinds } = light;
  return {
    ...light,
    kinds: { ...kinds, button: { ...kinds.button, ...own }, column: { ...kinds.column, ...own } },
  };
};
const SKINS = { none: skinWith(NONE), half: skinWith(HALF) };
export interface App {
  readonly setPlain: Playing["setPlain"];
  /** `isDressed` says that it's a look with all that can go beyond flat colors, and another shader draws that. */
  readonly wear: (edge: Edge, isDressed: boolean) => void;
}
const root = document.getElementById("app") as HTMLElement;
const page = fill(Page, "Home", { Plain: nothing, Off: null });
const playing = play(root, page, { skin: SKINS.none });
const app: App = {
  setPlain: (isPlain) => playing.setPlain(isPlain),
  wear: (edge, isDressed) => {
    playing.wear(isDressed ? dress(Page, asLook(SKINS[edge])) : SKINS[edge]);
  },
};
Object.assign(window, { app });
