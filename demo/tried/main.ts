// A page that somebody tries, without a board around it, while its drawing changes. Tests do that by hand, through `tried` in
// the console. On its own it shows a small shop.
import { change, readText } from "@fitzzero/quickdraw-ui/bones";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { type TryOptions, type Tried, tryPage } from "@fitzzero/quickdraw-ui/web/try";
import { now } from "#board/follow";
import { Trial } from "#twin/trial";
import { redraw } from "./redrawn";
import { refill } from "./refilled";

const SHOP = `Shop: screen, 390 x 844
  Head: row, 60 high
    Title: title "The shop", rest
    Bag: button "Bag"
  Search: field "Search the shelves"
  Goods: rest, scrolls
    Item: row, 76 high, many, only in filled
      Name: text "Tea from the hills", rest
      Buy: button "Buy"
    Empty: text "Nothing on the shelves.", only in empty
  Foot: row
    Call: button "Call us"
    Help: link "Help"
  Sure: over Shop, middle, 300 wide
    Ask: title "Put it into the bag?"
    Yes: button "Yes, please"
    No: button "No"

Bag: screen, 390 x 844
  Back: button "Back"
  List: text "One tea from the hills."
  Gift: switch "It's a present"
  Name: field "Your name"
  Pay: button "Pay"

Orders: database

Buy -> Sure: opens
No -> Sure: closes
Yes -> Shop: goes back
Shop.Bag -> Bag: opens
Shop.Head.Bag -> Bag: goes there
Bag.Back -> Shop: goes back
Bag.Pay -> Orders: writes to
`;
let tree = readText(SHOP).tree;
let page: Tried | undefined;
let app: ReturnType<typeof play> | undefined;
const element = document.getElementById("page") as HTMLElement;
const tried = {
  redraw,
  refill,
  /** Shows a page of this drawing as an app does that somebody goes to, with nothing around it. */
  play: (text: string, name: string, [wide, high]: readonly [wide: number, high: number]): void => {
    void page?.close();
    page = undefined;
    app?.close();
    for (const sheet of document.querySelectorAll("style[data-qd]")) {
      sheet.remove();
    }
    element.replaceChildren();
    Object.assign(element.style, { width: `${wide}px`, height: `${high}px` });
    const onChange = (): void => playing.show(trial.filled());
    const trial = new Trial({ tree: readText(text).tree, page: name, onChange, onSay: alert });
    const checks = watch((what) => console.warn(what));
    const playing = play(element, trial.filled(), { skin: bones, checks });
    app = playing;
    playing.show(trial.filled(), { at: "start" });
  },
  setPlain: (isPlain: boolean): void => app?.setPlain(isPlain),
  /** Tries a page of this drawing. */
  open: (text: string, name: string, how: Partial<TryOptions> = {}): void => {
    void page?.close();
    app?.close();
    app = undefined;
    element.replaceChildren();
    ({ tree } = readText(text));
    const onLeave = (): void => void page?.close();
    page = tryPage(element, { tree, page: name, skin: bones, onLeave, ...how });
  },
  /** Somebody else changes the drawing. Says what they couldn't do, and whether the page is still there. */
  draw: (lines: string): readonly [wrong: readonly string[], isThere: boolean | undefined] => {
    const { tree: next, moved, wrong } = change(tree, lines);
    tree = next;
    return [wrong.map(({ what }) => what), page?.show(tree, { to: (path) => now(path, moved) })];
  },
  at: () => page?.at(),
  close: () => page?.close(),
};
/** What the tests find in the console. */
export type TriedLab = typeof tried;
Object.assign(window, { tried });
if (!location.search.includes("empty")) {
  tried.open(SHOP, "Shop");
}
