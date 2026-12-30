// The part that one looks at: it runs here as it would in an app, in a look of the garden.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { larger, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { type Hatch, hatchOn, lookIn } from "../garden/hatch";
import { namesOn } from "../garden/room";
import { forParts } from "./look";
import { filesOf, type Part } from "./parts";

interface How {
  /** The name of its file in garden/. */
  readonly look: string;
  /** So much larger are its words. */
  readonly text: number;
  /** The browser draws it, and the engine stays out of it. */
  readonly isPlain: boolean;
}
/** Lets a part run in this element. What comes back puts another look on it. */
export async function playPart(
  root: HTMLElement,
  part: Part,
  { look, text, isPlain }: How,
): Promise<Hatch["dress"]> {
  const { drawing, app } = await filesOf(part);
  const skinOf = async (file: string, by = text): Promise<Skin> =>
    larger(forParts(await lookIn(file), drawing), by);
  let skin = await skinOf(look);
  /** Which page of the drawing one sees right now. The frame has another one for a phone. */
  let screen = "";
  const told: Screen<object> = {
    ...app,
    show: (...given) => {
      const page = app.show(...given);
      ({ screen } = page);
      return page;
    },
  };
  // What is drawn for a phone is as wide as one on a desk, too.
  root.classList.toggle("phone", drawing.boxes[0]?.wide === 390);
  const checks = watch((what) => console.warn(what));
  const playing = play(root, told, { skin, checks, isPlain });
  const dress = async (file: string, by?: number): Promise<void> => {
    skin = await skinOf(file, by);
    playing.wear(skin);
  };
  const hatch: Hatch = {
    setPlain: (is) => playing.setPlain(is),
    ...{ dress, hasNight: () => skin.dark !== undefined },
    ...hatchOn(root, () => namesOn(drawing, screen, skin)),
  };
  Object.assign(window, hatch);
  return dress;
}
