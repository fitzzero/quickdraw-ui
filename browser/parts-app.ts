// The app for parts.spec.ts: a page with a menu, and the button of that stands in a part. It runs in a window of its own.
import {
  box,
  button,
  column,
  drawing,
  fill,
  type Filled,
  row,
  same,
  screen,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Shop = drawing({
  Bar: row.high(60)({ Heading: title("The lamp shop").rest, More: button("More") }),
  Home: screen({
    Above: box.high(100),
    Bar: same("Bar"),
    Menu: column.wide(180).over("Home").below("Bar.More").at("right")({ Out: button("Sign out") }),
  }),
});
let isOpen = false;
const turn = (): void => {
  isOpen = !isOpen;
  playing.show(pageNow());
};
const pageNow = (): Filled =>
  fill(Shop, "Home", {
    Bar: { More: turn },
    Menu: isOpen ? { Out: () => undefined, onClose: turn } : null,
  });
const root = document.getElementById("app") as HTMLElement;
const playing = play(root, pageNow(), {
  skin: bones,
  isPlain: root.dataset["plain"] !== undefined,
});
