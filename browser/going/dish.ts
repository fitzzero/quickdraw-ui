import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";
import nowhere from "./nowhere";

interface State {
  /** Null when there is no such dish, and nothing until the server has said that. */
  readonly name: string | null | undefined;
  readonly draft: string;
}
async function load(id: string, set: Setter<State>): Promise<void> {
  const answer = await fetch(`/api/dish/${id}`);
  const name = answer.ok ? await answer.text() : null;
  set(() => ({ name }));
}
const dish: Page<Shared, "/dish/[id]?picture", State> = {
  tab: ({ name }) => name ?? "A dish",
  start: (_, before) => ({ name: before?.name, draft: before?.draft ?? "" }),
  follow: (set, { id }) => void load(id, set),
  show: (now, set, step) => {
    if (now.name === null) {
      return nowhere;
    }
    return fill(Drawing, "One dish", {
      Bar: bar(now),
      Name: now.name ?? "A dish",
      From: `From ${now.here.from ?? "elsewhere"}`,
      Next: () => step(({ picture = 1 }) => ({ picture: `${Number(picture) + 1}` })),
      Draft: { value: now.draft, onType: (draft) => set(() => ({ draft })) },
      Close: () => app.back() || app.replace("/"),
    });
  },
};
export default dish;
