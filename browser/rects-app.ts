// The app for rects.spec.ts: a sketch behind a page and one in it, which ask where the boxes around them are. Those are in all
// that scrolls: down, across, both at once, and from the end. What they hear is held against what the browser says.
import { column, drawing, fill, picture, row, screen, text } from "@fitzzero/quickdraw-ui/draw";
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
      Second: text("Second").high(400),
    }),
    Talk: column.high(90).scrollsFromTheEnd({
      Old: text("Old").high(200),
      New: text("New").high(40),
    }),
  }),
});
/** What the sketches ask for. In each of these boxes stands its own name, and that way a browser finds it. */
const ASKS = ["Title", "First", "Middle", "Second", "Old", "New"] as const;

export interface App {
  readonly playing: Playing;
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
      for (const says of ASKS) {
        const rect = rectOf(says);
        found.set(`${who} ${says}`, rect);
        pen.box(rect ?? { x: 0, y: 0, wide: 0, high: 0 }, { fill: 0x3f8fd840 });
      }
    },
    { key: who },
  );

const root = document.getElementById("app") as HTMLElement;
const page = fill(Page, "Home", { Beside: asking("Beside") }, { behind: asking("Behind") });
const playing = play(root, page, {
  ...{ skin: withoutNames(bones), isPlain: root.dataset["plain"] !== undefined },
});
/** The box in which this stands, and nothing else. */
const boxWith = (says: string): Element | undefined =>
  [...root.querySelectorAll("p,span")].find(({ textContent }) => textContent === says);
function apart(): ReturnType<App["apart"]> {
  const corners: Readonly<Record<string, Element | null>> = {
    Behind: root,
    Beside: root.querySelector("[aria-label=Beside]"),
  };
  const all = [...found].map(([key, rect]): [string, number] => {
    const [who = "", ...says] = key.split(" ");
    const [corner, box] = [corners[who], boxWith(says.join(" "))].map((one) =>
      one?.getBoundingClientRect(),
    );
    if (!corner || !box || !rect) {
      // Both of them say that it isn't there, or only one of them.
      return [key, box || rect ? Number.POSITIVE_INFINITY : 0];
    }
    const [x, y] = [box.x - corner.x - rect.x, box.y - corner.y - rect.y];
    const size = [box.width - rect.wide, box.height - rect.high];
    return [key, Math.max(...[x, y, ...size].map(Math.abs))];
  });
  return Object.fromEntries(all);
}
const app: App = { playing, apart, drawn };
Object.assign(window, { app });
