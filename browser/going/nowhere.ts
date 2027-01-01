import { fill } from "@fitzzero/quickdraw-ui/draw/fill";
import { link, words } from "@fitzzero/quickdraw-ui/draw/text";
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import { app, bar, type Shared } from "./app";
import Drawing from "./drawing";

const nowhere: Page<Shared> = {
  tab: "Not found",
  show: (now) => {
    const [all, back] = [link("all dishes", app.to("/")), link("go back", () => app.back())];
    const Hint = words("Is it one of ", all, "? Or ", back, ".");
    return fill(Drawing, "Not found", { Bar: bar(now), Hint });
  },
};
export default nowhere;
