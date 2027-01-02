import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly isOpen: boolean;
  readonly isBooked: boolean;
}

const foldOf = (
  isOpen: boolean,
  turn: () => void,
): Pick<Fill<typeof Drawing, "Order">, "is" | "More"> => ({
  is: isOpen ? "open" : null,
  More: turn,
});

export const app: Screen<State> = {
  start: () => ({ isOpen: false, isBooked: false }),
  show: ({ isOpen, isBooked }, set: Setter<State>) =>
    fill(Drawing, "Order", {
      ...foldOf(isOpen, () => set((now) => ({ isOpen: !now.isOpen }))),
      Book: isBooked ? { says: "Booked", onPress: null } : () => set(() => ({ isBooked: true })),
    }),
};
