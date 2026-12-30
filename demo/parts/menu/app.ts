import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Letter {
  readonly id: string;
  readonly from: string;
}
interface State {
  readonly letters: readonly Letter[];
  /** The `id` of the one whose menu is open. One menu is enough for all rows. */
  readonly open: string | null;
}

function menuOf(
  { letters, open }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Letters.Menu"> | null {
  const letter = letters.find(({ id }) => id === open);
  if (!letter) {
    return null;
  }
  const others = letters.filter((one) => one !== letter);
  return {
    Read: `#${letter.id}`,
    // The first one is there already.
    Keep:
      letter === letters[0]
        ? null
        : () => set(() => ({ letters: [letter, ...others], open: null })),
    Delete: () => set(() => ({ letters: others, open: null })),
    onClose: () => set(() => ({ open: null })),
  };
}
const LetterRow = ({ id, from }: Letter, set: Setter<State>): Fill<typeof Drawing, "Letter"> => ({
  From: from,
  More: {
    // A second press closes it.
    onPress: () => set(({ open }) => ({ open: open === id ? null : id })),
    called: `More for ${from}`,
  },
});

export const app: Screen<State> = {
  start: () => ({
    letters: [
      { id: "ada", from: "Ada Moss" },
      { id: "ben", from: "Ben Hale" },
      { id: "cleo", from: "Cleo Finn" },
    ],
    open: null,
  }),
  show: (now, set) =>
    fill(Drawing, "Letters", { Letter: each(now.letters, LetterRow, set), Menu: menuOf(now, set) }),
};
