// A page in the place of another one, with a drawing of its own. A build never sees it.
import { drawing, fill, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";
import { barDrawn } from "./drawing";

const Closed = drawing({
  Bar: barDrawn,
  Closed: screen({
    Why: title("It's always night down here"),
    Bar: same("Bar"),
    Hint: text("Come up to see the days"),
  }),
});
const closed: Page<Shared> = {
  tab: "Closed",
  show: (now) => fill(Closed, "Closed", { Bar: bar(now) }),
};
export default closed;
