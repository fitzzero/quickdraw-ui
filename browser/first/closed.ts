// A page in the place of another one, with a drawing of its own. A build never sees it.
import { drawing, fill, link, row, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { bar, type Shared } from "./app";

const Closed = drawing({
  Bar: row({ Dishes: link("All"), About: link("Us"), Days: link("Days") }),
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
