// The app for blank.spec.ts: pages of which one sees nothing, each for another reason, and all that `watch` says about them.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import {
  drawing,
  each,
  type Fill,
  fill,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const App = drawing({
  Dinner: screen({ Question: title, Dish: row.many({ Name: text }) }),
  Lamps: screen({ Hint: text("No lamps yet.") }),
});
/** The rows as a server sends them, or none as long as they are on their way. */
type Names = readonly unknown[] | undefined;
const pageOf = (name: "Dinner" | "Lamps", names: Names): ReturnType<typeof fill> =>
  name === "Lamps"
    ? fill(App, name, {})
    : fill(App, name, {
        Question: "What do we eat?",
        Dish: each(
          names?.map((says, id) => ({ id, says })),
          // A type says that it's text, and nobody asks the server.
          ({ says }): Fill<typeof App, "Dish"> => ({ Name: says as string }),
        ),
      });

const said: string[] = [];
const playing = new Map<string, Playing>();
const blank = {
  said,
  /** Which pages the engine draws by now. It only begins once the page has been there for a moment. */
  drawn: [] as string[],
  /** Puts an element into the document, or into a shadow root of its own, and plays a page in it. */
  play: (id: string, name: "Dinner" | "Lamps", style: string, isApart = false): void => {
    const home = document.createElement("div");
    const element = document.createElement("div");
    [home.id, element.id, element.style.cssText] = [`home of ${id}`, id, style];
    (isApart ? home.attachShadow({ mode: "open" }) : home).append(element);
    document.body.append(home);
    playing.set(
      id,
      play(element, pageOf(name, undefined), {
        skin: bones,
        checks: watch((what) => said.push(what)),
        onDrawn: (isDrawn) => isDrawn && blank.drawn.push(id),
      }),
    );
  },
  show: (id: string, names: Names): void => playing.get(id)?.show(pageOf("Dinner", names)),
  /** Ends a page, and takes its element out of the document. */
  close: (id: string): void => {
    playing.get(id)?.close();
    document.getElementById(`home of ${id}`)?.remove();
  },
};
export type Blank = typeof blank;
Object.assign(window, { blank });
