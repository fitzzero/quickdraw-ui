// The app for table-sign.spec.ts: a table without any rows, whose heads are links. So each of its columns is only as wide as its head.
import { drawing, each, fill, link, row, screen, table, text } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Drawing = drawing({
  Page: screen({
    Files: table({
      Heads: row({ "By name": link("Name"), "By size": link("Size"), "By day": link("Changed") }),
      File: row.many({ Name: text, Size: text, Day: text }),
    }),
  }),
});
export interface State {
  /** The words of the head by which the rows are sorted. */
  readonly by?: string;
}
/** What the window has of it. */
export interface SignApp {
  readonly set: Setter<State>;
}

const start: State = {};
const File = (name: string) => ({ Name: name, Size: "", Day: "" });
play(
  document.getElementById("app") as HTMLElement,
  {
    start: () => start,
    follow: (set: Setter<State>) => {
      Object.assign(window, { app: { set } satisfies SignApp });
      return () => undefined;
    },
    show: ({ by }: State) => {
      const headOf = (says: string) => ({
        to: `?by=${says}`,
        sorted: by === says ? ("down" as const) : undefined,
      });
      return fill(Drawing, "Page", {
        "By name": headOf("Name"),
        "By size": headOf("Size"),
        "By day": headOf("Changed"),
        File: each([], File),
      });
    },
  },
  { skin: bones },
);
