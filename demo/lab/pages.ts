// The pages of a drawing: one for each screen. A back end has no screens, so it's shown as a whole.
import type { Box, Tree } from "@fitzzero/quickdraw-ui/bones";
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";

export interface LabPage {
  /** What the address bar says for it. */
  readonly key: string;
  /** The drawing it's from. */
  readonly from: string;
  readonly name: string;
  readonly drawing: Drawing;
  readonly screen: string;
  readonly wide: number;
  readonly high: number;
  /** Arrows that nobody can follow here, because they lead from one part of a back end to another. */
  readonly arrows: number;
}

/** "one-chat" is "One chat". */
const titleOf = (file: string): string => {
  const words = file.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What a drawing without a size gets: a phone in a narrow window, else a desk. */
const PHONE = { wide: 390, high: 844 };
const DESK = { wide: 1280, high: 800 };

export function pagesOf(file: string, drawing: Drawing, isNarrow: boolean): readonly LabPage[] {
  const from = titleOf(file);
  const usual = isNarrow ? PHONE : DESK;
  const screens = drawing.boxes.filter(({ kind }) => kind === "screen");
  if (screens.length === 0) {
    const whole = wholeOf(from, drawing, isNarrow);
    const arrows = drawing.arrows.length;
    return [{ key: file, from, name: from, drawing: whole, screen: from, ...usual, arrows }];
  }
  return screens.map(({ name, wide = usual.wide, high = usual.high }) => ({
    key: `${file}/${name}`,
    from,
    name,
    drawing,
    screen: name,
    wide,
    high,
    arrows: 0,
  }));
}

/** All boxes at the top of a drawing on one page: below each other on a phone, else side by side. */
function wholeOf(name: string, { boxes }: Tree, isNarrow: boolean): Drawing {
  const inside = boxes.map((box): Box => (isNarrow ? box : { at: "top", ...box }));
  const page: Box = {
    name,
    kind: "screen",
    scrolls: true,
    ...(!isNarrow && { row: true }),
    inside,
  };
  return { boxes: [page], arrows: [] } as unknown as Drawing;
}
