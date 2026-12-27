// The pages of a drawing on which the engine and the browser are compared: one for each screen. A back end has no screens, so
// it's shown as a whole.
import type { Box, Tree } from "@fitzzero/quickdraw-ui/bones";
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";

export interface OnePage {
  /** What the address bar says for it. */
  readonly key: string;
  readonly drawing: Drawing;
  readonly screen: string;
  readonly wide: number;
  readonly high: number;
}
/** What a drawing without a size gets. */
const PHONE = { wide: 390, high: 844 };

export function pagesOf(file: string, drawing: Drawing): readonly OnePage[] {
  const screens = drawing.boxes.filter(({ kind }) => kind === "screen");
  if (screens.length === 0) {
    return [{ key: file, drawing: wholeOf(file, drawing), screen: file, ...PHONE }];
  }
  return screens.map(({ name, wide = PHONE.wide, high = PHONE.high }) => ({
    ...{ key: `${file}/${name}`, drawing, screen: name, wide, high },
  }));
}

/** All boxes at the top of a drawing on one page, below each other. */
function wholeOf(name: string, { boxes: inside }: Tree): Drawing {
  const page: Box = { name, kind: "screen", scrolls: true, inside };
  return { boxes: [page], arrows: [] } as unknown as Drawing;
}
