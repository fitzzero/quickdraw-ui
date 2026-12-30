// What the checks of a look ask a page in a browser: how its boxes are called, whether something is too small or cut off, and how
// easy its words are to read. The garden has it, and so has every part to take.
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
import {
  type Contrast,
  contrastsIn,
  hideWords,
  showWords,
  switchesIn,
  type Words,
} from "./contrast";
import { findRoom, type Names } from "./room";

/** They find it at the window, so that they needn't load all of this for each picture. */
export interface Hatch {
  /** Lets the browser draw the page, or the engine again. */
  readonly setPlain: (isPlain: boolean) => void;
  /** Another look, by the name of its file, with words that are so much larger. */
  readonly dress: (file: string, larger?: number) => Promise<void>;
  /** Whether the look that is on has colors of its own for the night. */
  readonly hasNight: () => boolean;
  /** The name of each box, by the class of its element. */
  readonly names: () => Names;
  readonly findRoom: () => ReturnType<typeof findRoom>;
  readonly hideWords: (asks: readonly string[]) => readonly Words[];
  readonly showWords: () => void;
  readonly contrastsIn: typeof contrastsIn;
  readonly switchesIn: (picture: string) => Promise<readonly Contrast[]>;
}
/** What of it is the same on each page: it only asks what stands in this element. */
export const hatchOn = (
  root: HTMLElement,
  names: Hatch["names"],
): Omit<Hatch, "setPlain" | "dress" | "hasNight"> => ({
  names,
  findRoom: () => findRoom(root, names()),
  hideWords: (asks) => hideWords(root, asks),
  ...{ showWords, contrastsIn },
  switchesIn: (picture) => switchesIn(root, picture),
});
/** Every file in garden/ is a look, so whoever adds one tells nobody. */
export async function lookIn(file: string): Promise<Skin> {
  const { default: look } = (await import(`../../garden/${file}.ts`)) as { default: Skin };
  return look;
}
