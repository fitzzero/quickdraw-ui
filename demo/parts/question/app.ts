import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { server } from "../server";
import Drawing from "./drawing";

interface State {
  readonly lists: readonly string[];
  /** Which one somebody wants to delete, and how that goes. */
  readonly asked: { readonly list: string; readonly is: "open" | "going" | "wrong" } | null;
}

function questionOf(
  { asked }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.Question"> | null {
  if (asked === null) {
    return null;
  }
  const { list, is } = asked;
  const close = (): void => set(() => ({ asked: null }));
  const go = async (): Promise<void> => {
    set(() => ({ asked: { list, is: "going" } }));
    try {
      await server.delete(list);
      set(({ lists }) => ({ lists: lists.filter((one) => one !== list), asked: null }));
    } catch {
      set(() => ({ asked: { list, is: "wrong" } }));
    }
  };
  const isGoing = is === "going";
  return {
    is: is === "wrong" ? "wrong" : null,
    Ask: `Delete “${list}”?`,
    Keep: isGoing ? null : close,
    "Do it": { says: isGoing ? "One moment…" : "Delete it", onPress: isGoing ? null : go },
    onClose: isGoing ? null : close,
  };
}

const ListRow = (list: string, set: Setter<State>): Fill<typeof Drawing, "List"> => ({
  Name: list,
  Delete: {
    onPress: () => set(() => ({ asked: { list, is: "open" } })),
    called: `Delete ${list}`,
  },
});

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], asked: null }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      List: { ...each(now.lists, ListRow, set), says: "My lists" },
      Question: questionOf(now, set),
    }),
};
