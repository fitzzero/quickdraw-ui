import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly lists: readonly string[];
  /** What somebody types as the name of a new one, or null while nobody makes one. */
  readonly name: string | null;
  /** Why it can't be called that. */
  readonly wrong: string | null;
}

function newOneOf(
  { name, wrong }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.New one"> | null {
  if (name === null) {
    return null;
  }
  const list = name.trim();
  const close = (): void => set(() => ({ name: null, wrong: null }));
  const make = (): void =>
    set(({ lists }) =>
      lists.includes(list)
        ? { wrong: "There is one with that name already." }
        : { lists: [list, ...lists], name: null, wrong: null },
    );
  return {
    is: wrong === null ? null : "wrong",
    Name: {
      value: name,
      onType: (words) => set(() => ({ name: words, wrong: null })),
      onEnter: () => (list === "" ? undefined : make()),
    },
    Wrong: wrong ?? "",
    Cancel: close,
    Make: list === "" ? null : make,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], name: null, wrong: null }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      New: () => set(() => ({ name: "" })),
      List: { ...each(now.lists, (list) => list), says: "My lists" },
      "New one": newOneOf(now, set),
    }),
};
