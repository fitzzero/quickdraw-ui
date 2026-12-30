// Something lies over all of this page, as a board does that fills the window. So the first step back only takes that away.
import { Back } from "#web/board/back";
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import Drawing from "./drawing";

const over: Page<Shared, string, { readonly isOver: boolean }> = {
  tab: "A board",
  start: () => ({ isOver: true }),
  follow: (set) => {
    const listens = new AbortController();
    const back = new Back(() => set(() => ({ isOver: false })), listens.signal);
    back.begin();
    return () => {
      back.end();
      listens.abort();
    };
  },
  show: (now) =>
    fill(Drawing, "Not found", {
      Bar: bar(now),
      Hint: now.isOver ? "A board lies over it" : "The board is gone",
    }),
};
export default over;
