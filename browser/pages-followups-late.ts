import { drawing, fill, link, row, screen, title } from "@fitzzero/quickdraw-ui/draw";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";

const LateDrawing = drawing({
  Late: screen({
    Bar: row({ Home: link("Home"), Week: link("Week") }),
    Name: title("Late page"),
  }),
});

const late: Page<object, "/late"> = {
  tab: "Late page",
  show: () =>
    fill(LateDrawing, "Late", {
      Home: "/",
      Week: "/week",
    }),
};

export default late;
