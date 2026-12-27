// The page with the menus, running. In the address: `?plain` leaves it to the browser, and `?count=300` is for more plans.
// With `?open`, one of the menus is open from the beginning. `?shipped` leaves out what only helps while developing.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { plansWith } from "./screen";

const asked = new URLSearchParams(location.search);
const root = document.getElementById("app");
if (root) {
  const plans = plansWith(Number(asked.get("count") ?? 5), asked.has("open"));
  const playing = play(root, plans, {
    skin: bones,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  Object.assign(window, { playing });
}
