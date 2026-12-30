// The app for table-still.spec.ts: a long page with a table further down, whose columns come from code.
import { drawing, each, fill, row, screen, table, text } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const cells = { Who: text, When: text.many, Says: text };
const Drawing = drawing({
  Page: screen.scrolls({
    Above: text,
    Runs: table({
      Heads: row({ Name: text("Name"), Week: text.many, Note: text("Note") }),
      Run: row.many(cells),
      "Low run": row.many.high(40)(cells),
    }),
  }),
});
export interface State {
  /** So many lines stand above the table. */
  readonly above: number;
  /** All rows are equally high then. So a page only has some of them, when there are many. */
  readonly isLow: boolean;
  readonly rows: readonly { readonly id: number; readonly who: string; readonly says: string }[];
  readonly weeks: readonly string[];
}
/** What the window has of it. */
export interface TableApp {
  readonly set: Setter<State>;
}

const start: State = { above: 60, isLow: false, rows: [], weeks: [] };
const Run = ({ who, says }: State["rows"][number], weeks: State["weeks"]) => ({
  Who: who,
  When: each(weeks, (week) => `${who.length} in ${week}`),
  Says: says,
});
play(
  document.getElementById("app") as HTMLElement,
  {
    start: () => start,
    follow: (set: Setter<State>) => {
      Object.assign(window, { app: { set } satisfies TableApp });
      return () => undefined;
    },
    show: ({ above, isLow, rows, weeks }: State) =>
      fill(Drawing, "Page", {
        Above: Array.from({ length: above }, (_, k) => `Line ${k + 1}`).join("\n"),
        Week: each(weeks, (week) => week),
        Run: each(isLow ? [] : rows, Run, weeks),
        "Low run": each(isLow ? rows : [], Run, weeks),
      }),
  },
  { skin: bones },
);
