// For tests only: a board as somebody has it open, but without a browser.
import { MEANS, widths } from "#board/fixture";
import { Room } from "#board/room";
import type { Beside, Wire } from "#board/wire";
import { Surface } from "#web/board/surface";

/** A board on which this is drawn. Nobody hears what happens on it. */
export function surfaceWith(
  text: string,
  places: NonNullable<Beside["places"]> = {},
  notes: NonNullable<Beside["notes"]> = [],
): Surface {
  const room = new Room({ n: 0, text, beside: { places, notes } }, () => 0);
  return surfaceOn({
    page: "mine",
    follow: (heard) => {
      heard(room.start());
      return nothing;
    },
    send: () => Promise.resolve({ wrong: [] }),
    hand: nothing,
    hands: () => nothing,
  });
}
/** The window of one of those who are at this board. */
export function surfaceOn(wire: Omit<Wire, "talk">): Surface {
  const ears = { wake: nothing, refresh: nothing, follow: nothing, say: nothing };
  const surface = new Surface(wire, { ...MEANS, wideOf: widths }, ears);
  surface.pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
  surface.strokes.open();
  return surface;
}
const nothing = (): void => {};
