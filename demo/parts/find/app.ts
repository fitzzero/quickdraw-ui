import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const PLACES = [
  { id: "north", says: "North pier", about: "Ten boats, two free berths." },
  { id: "south", says: "South pier", about: "Six boats by the fuel dock." },
  { id: "fuel", says: "Fuel dock", about: "Open until six this evening." },
  { id: "office", says: "Harbour office", about: "Charts, maps and tide tables." },
  { id: "lamp", says: "Sea wall lamp", about: "Lit from dusk until dawn." },
] as const;
type PlaceId = (typeof PLACES)[number]["id"];

interface State {
  readonly at: PlaceId;
  readonly isOpen: boolean;
}

function jumpOf(
  { isOpen }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Harbour.Jump"> | null {
  if (!isOpen) {
    return null;
  }
  const close = (): void => set(() => ({ isOpen: false }));
  return {
    Where: {
      value: null,
      options: PLACES,
      onChoose: (id: PlaceId) => set(() => ({ at: id, isOpen: false })),
    },
    Cancel: close,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({ at: "north", isOpen: false }),
  show: (now, set) => {
    const place = PLACES.find(({ id }) => id === now.at) ?? PLACES[0];
    return fill(Drawing, "Harbour", {
      Open: () => set(() => ({ isOpen: true })),
      Place: place.says,
      About: place.about,
      Jump: jumpOf(now, set),
    });
  },
};
