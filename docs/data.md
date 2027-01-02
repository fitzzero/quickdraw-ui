# Data from a server

A list can be on its way. It can fail to come, and it can have nothing in it. Draw all of that as [states](drawing.md#lists-states-and-what-scrolls), and code only says which one it is. This page waits for its dishes. When they don't come, it says so, and one can try again. [A list from a server](parts.md#a-list-from-a-server) has the same to take, with a picture, a link and a button in each row.

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Dinner: screen({
    Question: title("What do we eat tonight?"),
    List: column.rest.scrolls.states({
      filled: { Dish: row.many({ Name: text("Soup").example }) },
      loading: { Wait: text("One moment, please.").at("middle") },
      empty: { Nothing: text("Nobody has an idea yet.").at("middle") },
      failed: {
        Sorry: text("The dishes couldn't come.").at("middle"),
        Again: button("Try again").at("middle"),
      },
    }),
  }),
});
```

```ts
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

type Dish = { id: number; name: string };
type State = { dishes: Dish[] | undefined; hasFailed: boolean };

async function load(set: Setter<State>): Promise<void> {
  set(() => ({ hasFailed: false }));
  try {
    const answer = await fetch("/api/dishes");
    if (!answer.ok) {
      throw new Error(answer.statusText);
    }
    const dishes = (await answer.json()) as Dish[];
    set(() => ({ dishes }));
  } catch {
    set(() => ({ hasFailed: true }));
  }
}
function stateOf({ dishes, hasFailed }: State): "filled" | "empty" | "failed" | "loading" {
  if (dishes) {
    return dishes.length > 0 ? "filled" : "empty";
  }
  return hasFailed ? "failed" : "loading";
}

export const dinner: Screen<State> = {
  start: () => ({ dishes: undefined, hasFailed: false }),
  follow: (set) => {
    void load(set);
    return () => undefined;
  },
  show: (now, set) =>
    fill(Drawing, "Dinner", {
      List: stateOf(now),
      Dish: each(now.dishes, ({ name }) => ({ Name: name })),
      Again: () => load(set),
    }),
};
```

- **`each` takes `undefined`** as long as nothing has come. So nobody has to make up an empty list.
- **`set` does nothing once the page is closed.** So an answer that comes too late does no harm.
- **`follow` is also for a line that stays open,** such as a socket. What it gives back closes that, together with the page.
- **The compiler believes you what the server sends.** When it sends something else, a page can stay blank, and [`watch`](code.md#while-you-develop) says why.
- **What a press does, show at once,** and tell the server then. When that says no, take it back with one more `set`, and say so. For forms paired with `quickdraw-core`, [`editsOf`](forms.md#saving-with-quickdraw-core) does that in one line per input.
- **Whoever can't see the page** hears nothing of all this by itself: [What you say yourself](accessibility.md#what-you-say-yourself).
