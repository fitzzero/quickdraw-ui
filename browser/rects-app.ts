// The app for rects.spec.ts: a sketch behind a page, one in it and one on top, which ask where the boxes around them are. Those are in all
// that scrolls: down, across, both at once, and from the end. Some are in the rows of a list, in a list in those, and in one that
// is so long that only some of its rows exist. What the sketches hear is held against what the browser says.
import {
  column,
  drawing,
  each,
  fill,
  picture,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Rect, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Home: screen({
    Head: row.high(40)({ Title: text("Title").rest, Beside: picture.wide(60).high(20) }),
    Main: column.rest.scrolls({
      First: text("First").high(90),
      Strip: row.high(50).scrolls({
        Start: text("Start").wide(300).high(30),
        Middle: text("Middle").wide(120).high(30),
        End: text("End").wide(500).high(30),
      }),
      Card: column.many({
        Name: text.high(24),
        Books: row({ Book: text.wide(60).high(20).many }),
      }),
      Second: text("Second").high(400),
    }),
    Long: column.high(60).scrolls({ Line: text.high(30).many }),
    Talk: column.high(90).scrollsFromTheEnd({
      Old: text("Old").high(200),
      New: text("New").high(40),
    }),
    // It lies on all of that, and lets every hand through.
    Over: picture.over("Home"),
  }),
});
/** What the sketches ask for, and what stands in that box. That way, a browser finds it. */
const ASKS: readonly (readonly [says: string, name?: string, id?: number])[] = [
  ...(["Title", "First", "Middle", "Second", "Old", "New"] as const).map((says) => [says] as const),
  ...[1, 3].map((id) => [`Card ${id}`, "Name", id] as const),
  ...[12, 31].map((id) => [`Book ${id}`, "Book", id] as const),
  // One sees the first two, and the last one doesn't exist until somebody gets there.
  ...[1, 40, 1498].map((id) => [`Line ${id}`, "Line", id] as const),
];

interface State {
  readonly cards: readonly number[];
}
export interface App {
  readonly playing: Playing;
  readonly set: Setter<State>;
  /** How far each box is from where a sketch has found it, by who that was and what stands in the box. */
  readonly apart: () => Readonly<Record<string, number>>;
  /** How often each of them was drawn. */
  readonly drawn: Record<string, number>;
}
const found = new Map<string, Rect | undefined>();
const drawn: App["drawn"] = {};
const asking = (who: string): Sketch =>
  sketch(
    who,
    (pen, { rectOf }) => {
      drawn[who] = (drawn[who] ?? 0) + 1;
      for (const [says, name = says, id] of ASKS) {
        const rect = rectOf(name, id);
        found.set(`${who} ${says}`, rect);
        pen.box(rect ?? { x: 0, y: 0, wide: 0, high: 0 }, { fill: 0x3f8fd840 });
      }
    },
    { key: who },
  );

let set: App["set"] = () => undefined;
/** With larger letters, a list only leaves rows out when it has more than 1,000. */
const lines = Array.from({ length: 1500 }, (_, id) => id);
const root = document.getElementById("app") as HTMLElement;
const [beside, over, behind] = [asking("Beside"), asking("Over"), asking("Behind")];
const playing = play(
  root,
  {
    start: (): State => ({ cards: [1, 2, 3] }),
    show: ({ cards }, change) => {
      set = change;
      return fill(
        Page,
        "Home",
        {
          ...{ Beside: beside, Over: over },
          Card: each(cards, (card) => ({
            Name: `Card ${card}`,
            Book: each(
              [1, 2, 3].map((book) => card * 10 + book),
              (book) => `Book ${book}`,
            ),
          })),
          Line: each(lines, (id) => `Line ${id}`),
        },
        { behind },
      );
    },
  },
  { skin: withoutNames(bones), isPlain: root.dataset["plain"] !== undefined },
);
/** Only the browser or only the sketch has it. */
const NEVER = Number.POSITIVE_INFINITY;
/** The box in which this stands, and nothing else. */
const boxWith = (says: string): Element | undefined =>
  [...root.querySelectorAll("p,span")].find(({ textContent }) => textContent === says);
function apart(): ReturnType<App["apart"]> {
  const corners: Readonly<Record<string, Element | null>> = {
    Behind: root,
    Beside: root.querySelector("[aria-label=Beside]"),
    Over: root.querySelector("[aria-label=Over]"),
  };
  const all = [...found].map(([key, rect]): [string, number] => {
    const [who = "", ...says] = key.split(" ");
    const [corner, box] = [corners[who], boxWith(says.join(" "))].map((one) =>
      one?.getBoundingClientRect(),
    );
    if (!corner || !box || !rect) {
      // Both of them say that it isn't there, or only one of them.
      return [key, box || rect ? NEVER : 0];
    }
    const [x, y] = [box.x - corner.x - rect.x, box.y - corner.y - rect.y];
    const size = [box.width - rect.wide, box.height - rect.high];
    return [key, Math.max(...[x, y, ...size].map(Math.abs))];
  });
  return Object.fromEntries(all);
}
const app: App = { playing, apart, drawn, set: (change) => set(change) };
Object.assign(window, { app });
