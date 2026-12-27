// For tests only: a board as somebody has it open, but without a browser. Nobody else draws on it.
import { MEANS, widths } from "#board/fixture";
import { Room } from "#board/room";
import type { Beside } from "#board/wire";
import { Surface } from "#web/board/surface";

export function surfaceWith(
  text: string,
  places: NonNullable<Beside["places"]> = {},
  notes: NonNullable<Beside["notes"]> = [],
): Surface {
  const room = new Room({ n: 0, text, beside: { places, notes } });
  const nothing = (): void => {};
  const surface = new Surface(
    {
      page: "mine",
      follow: (heard) => {
        heard(room.start());
        return nothing;
      },
      send: () => Promise.resolve({ wrong: [] }),
      hand: nothing,
      hands: () => nothing,
    },
    { ...MEANS, wideOf: widths },
    { wake: nothing, refresh: nothing, follow: nothing, say: nothing },
  );
  surface.pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
  surface.strokes.open();
  return surface;
}
