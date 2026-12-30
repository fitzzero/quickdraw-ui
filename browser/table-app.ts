// The app for table-still.spec.ts: a long page with a table further down, whose columns come from code.
import {
  box,
  drawing,
  each,
  field,
  fill,
  row,
  screen,
  table,
  text,
} from "@fitzzero/quickdraw-ui/draw";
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
      "Open run": row.many({ ...cells, Says: field("Says") }),
      "Tagged run": row.many({ ...cells, Says: row({ Space: box.rest, Tag: text.many }) }),
    }),
  }),
});
export interface State {
  /** So many lines stand above the table. */
  readonly above: number;
  /** All rows are equally high then. So a page only has some of them, when there are many. */
  readonly isLow: boolean;
  /** What they say stands at the end of its column, each word by itself. */
  readonly isTagged: boolean;
  /** Somebody can write into them, and they stand in the order of what is written there. */
  readonly isOpen: boolean;
  readonly rows: readonly { readonly id: number; readonly who: string; readonly says: string }[];
  readonly weeks: readonly string[];
}
/** What the window has of it. */
export interface TableApp {
  readonly set: Setter<State>;
}

const start: State = {
  ...{ above: 60, isLow: false, isOpen: false, isTagged: false },
  ...{ rows: [], weeks: [] },
};
const Run = ({ who, says }: State["rows"][number], weeks: State["weeks"]) => ({
  Who: who,
  When: each(weeks, (week) => `${who.length} in ${week}`),
  Says: says,
});
const sorted = (rows: State["rows"]): State["rows"] =>
  [...rows].sort((one, other) => one.says.localeCompare(other.says));
play(
  document.getElementById("app") as HTMLElement,
  {
    start: () => start,
    follow: (set: Setter<State>) => {
      Object.assign(window, { app: { set } satisfies TableApp });
      return () => undefined;
    },
    show: ({ above, isLow, isOpen, isTagged, rows, weeks }: State, set: Setter<State>) =>
      fill(Drawing, "Page", {
        Above: Array.from({ length: above }, (_, k) => `Line ${k + 1}`).join("\n"),
        Week: each(weeks, (week) => week),
        Run: each(isLow || isOpen || isTagged ? [] : rows, Run, weeks),
        "Low run": each(isLow ? rows : [], Run, weeks),
        "Tagged run": each(
          isTagged ? rows : [],
          ({ says, ...one }, all) => ({
            ...{ Who: Run({ says, ...one }, all).Who, When: Run({ says, ...one }, all).When },
            Tag: each(says.split(" "), (word) => word),
          }),
          weeks,
        ),
        "Open run": each(
          isOpen ? sorted(rows) : [],
          ({ id, who, says }, all) => ({
            ...Run({ id, who, says }, all),
            Says: {
              value: says,
              onType: (now: string) =>
                set(({ rows: before }) => ({
                  rows: before.map((one) => (one.id === id ? { ...one, says: now } : one)),
                })),
            },
          }),
          weeks,
        ),
      }),
  },
  { skin: bones },
);
