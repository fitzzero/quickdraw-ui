// The boats in a harbour, as a table that runs. In the address: `?count=300` is for more or fewer of them, `?plain` leaves the page
// to the browser, and `?names` shows the names of all boxes.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { mooringsWith } from "./screen";

const asked = new URLSearchParams(location.search);
const root = document.getElementById("app");
if (root) {
  play(root, mooringsWith(Number(asked.get("count") ?? 1000)), {
    skin: asked.has("names") ? bones : withoutNames(bones),
    isPlain: asked.has("plain"),
    checks: watch((what) => console.warn(what)),
  });
}
