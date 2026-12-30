import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly lists: readonly string[];
  /** What somebody types as the name of a new one, or null while nobody makes one. */
  readonly name: string | null;
  /** Another one is called like that already. */
  readonly isTaken: boolean;
}

function newOneOf(
  { name, isTaken }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.New one"> | null {
  if (name === null) {
    return null;
  }
  const list = name.trim();
  const close = (): void => set(() => ({ name: null, isTaken: false }));
  const make = (): void =>
    set(({ lists }) =>
      lists.includes(list) ? { isTaken: true } : { lists: [list, ...lists], name: null },
    );
  return {
    Name: {
      value: name,
      onType: (words) => set(() => ({ name: words, isTaken: false })),
      onEnter: () => (list === "" ? undefined : make()),
      wrong: isTaken,
    },
    Cancel: close,
    Make: list === "" ? null : make,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], name: null, isTaken: false }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      New: () => set(() => ({ name: "" })),
      List: { ...each(now.lists, (list) => list), says: "My lists" },
      "New one": newOneOf(now, set),
    }),
};
