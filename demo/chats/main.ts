// The chat page, running. In the address: `?plain` leaves it to the browser, and `?count=300` is for more
// chats. `?every=5000` says how often somebody comes online or goes, in milliseconds, and 0 is never. `?faces` gives
// people a face, each with an address of its own.
// `?shipped` leaves out what only helps while developing, as an app does that people use. And `?costs` says
// what a picture costs on this device.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { play } from "@fitzzero/quickdraw-ui/web";
import { showCosts } from "./costs";
import { look } from "./look";
import { chatsWith, comeAndGo } from "./screen";

const asked = new URLSearchParams(location.search);

const [count, every] = [Number(asked.get("count") ?? 20), Number(asked.get("every") ?? 1500)];

const root = document.getElementById("app");
if (root) {
  if (asked.has("costs")) {
    showCosts(root);
  }
  const follow = every > 0 ? comeAndGo(every) : undefined;
  play(root, chatsWith(count, follow, asked.has("faces")), {
    skin: look,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
}
