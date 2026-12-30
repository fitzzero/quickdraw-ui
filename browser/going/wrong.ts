// This page begins, and can't show anything.
import type { Page } from "@fitzzero/quickdraw-ui/web/pages";
import type { Shared } from "./app";

const wrong: Page<Shared> = {
  tab: "A wrong one",
  show: () => {
    throw new Error("Nobody can show this");
  },
};
export default wrong;
