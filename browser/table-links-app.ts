// The app for table-links.spec.ts: a table with links among the words of its cells, and with rows that somebody can choose.
import {
  drawing,
  each,
  fill,
  link,
  row,
  screen,
  table,
  text,
  title,
  words,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Drawing = drawing({
  Page: screen({
    Name: title("Boats"),
    Boats: table({
      Heads: row({ Boat: text("Boat"), Note: text("Note") }),
      Line: row.many({ Boat: text, Note: text }),
    }),
  }),
});
export interface State {
  readonly canChoose: boolean;
  /** The one that somebody has chosen. */
  readonly chosen: number | undefined;
  /** What stands in the notes leads somewhere. */
  readonly hasLinks: boolean;
}
/** What the window has of it. */
export interface TableLinks {
  readonly set: Setter<State>;
  /** What somebody has pressed. */
  readonly heard: string[];
}

const heard: string[] = [];
const start: State = { canChoose: true, chosen: undefined, hasLinks: true };
/** Each is one long word, so on a narrow page the table has no room. */
const BOATS = ["Sternschnuppenfängerin", "Meeresbodenbewohner", "Küstenwachenschiffchen"];
play(
  document.getElementById("app") as HTMLElement,
  {
    start: () => start,
    follow: (set: Setter<State>) => {
      Object.assign(window, { app: { set, heard } satisfies TableLinks });
      return () => undefined;
    },
    show: ({ canChoose, chosen, hasLinks }: State, set: Setter<State>) =>
      fill(Drawing, "Page", {
        Line: each(
          BOATS,
          (boat, now) => ({
            Boat: boat,
            Note: now.hasLinks
              ? words("See ", link("the plan", "/plans/7"), " or ", link("undo", now.undo))
              : "Leaves at six",
            ...(now.canChoose && {
              on: now.chosen === BOATS.indexOf(boat),
              onPress: () => {
                heard.push(boat);
                set(() => ({ chosen: BOATS.indexOf(boat) }));
              },
            }),
          }),
          { canChoose, chosen, hasLinks, undo: () => void heard.push("undo") },
        ),
      }),
  },
  { skin: bones },
);
