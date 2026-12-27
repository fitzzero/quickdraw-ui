// A page with things that one can press, running. In the address: `?plain` leaves it to the browser, `?count=300` is for
// more of them, and with `?open`, the dialog is open from the beginning. `?flat` is the same look without any thickness,
// for whoever wants to compare. `?shipped` leaves out what only helps while developing.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { play } from "@fitzzero/quickdraw-ui/web";
import { flat } from "../garden/flat";
import { look } from "./look";
import { repairsWith } from "./screen";

const asked = new URLSearchParams(location.search);
const root = document.getElementById("app");
if (root) {
  const page = repairsWith(Number(asked.get("count") ?? 50), asked.has("open"));
  const playing = play(root, page, {
    skin: asked.has("flat") ? flat(look) : look,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  Object.assign(window, { playing });
}
