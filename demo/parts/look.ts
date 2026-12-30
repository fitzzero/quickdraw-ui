// A look of the garden on a part. It was made for one page and names the boxes of that, so here only the rest of it counts,
// which is for any drawing. What such a look doesn't say about other drawings, this adds. So it's for this page only.
import { entries, type Entry } from "@fitzzero/quickdraw-ui/bones";
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";
import type { Look, Skin } from "@fitzzero/quickdraw-ui/skin";

type Buttons = readonly Entry[];
type Named = Readonly<Record<string, Look>>;
/**
 * A button can hold other boxes, such as a face and a name. Then it has the room and the corners of a row, and in most looks
 * that's none, because they give some to their own one, by its name. So here it has those of any other button.
 */
function roomIn(buttons: Buttons, { kinds }: Skin): Named {
  const holders = buttons.filter(({ box: { inside } }) => inside);
  return Object.fromEntries(
    holders.map(({ box, path }) => {
      const look = { ...kinds.button, ...kinds[box.row ? "row" : "column"] };
      const { pad = 0, round = 0, line = 0 } = look;
      return [path, { pad, round, line }];
    }),
  );
}
/** One can see through the buttons of some looks. One that lies on top would then be hard to read, such as on a photo. */
function groundOf(buttons: Buttons, { over }: Pick<Skin, "over">): Named {
  const { fill } = over ?? {};
  const tops = buttons.filter(({ box }) => box.over !== undefined);
  return Object.fromEntries(tops.map(({ path }) => [path, fill === undefined ? {} : { fill }]));
}
export function forParts({ boxes: _boxes, dark, ...look }: Skin, drawing: Drawing): Skin {
  const buttons = entries(drawing).filter(({ box: { kind, many } }) => kind === "button" && !many);
  const isClear = (look.kinds.button?.fill ?? 0) % 256 < 255;
  const tops = isClear ? buttons : [];
  return {
    ...look,
    // There, the boxes at the edges have the room. Here a part begins right at the edge.
    kinds: { ...look.kinds, screen: { pad: 20, gap: 16 } },
    boxes: { ...roomIn(buttons, look), ...groundOf(tops, look) },
    ...(dark && { dark: { ...dark, boxes: groundOf(tops, dark) } }),
  };
}
