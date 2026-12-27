// The page with the high scores, running. In the address: `?plain` leaves it to the browser, and `?count=300` is for more
// people. `?every=5000` says how often somebody has played, in milliseconds, and 0 is never. With `?moves=2000`, rows are on
// their way for so long, for whoever wants to look closely. `?shipped` leaves out what only helps while developing.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { bones, type Skin } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { othersPlay, scoresWith } from "./screen";

const asked = new URLSearchParams(location.search);
const [count, every] = [Number(asked.get("count") ?? 20), Number(asked.get("every") ?? 1500)];
const moves = asked.get("moves");
const skin: Skin = moves ? { ...bones, many: { ...bones.many, moves: Number(moves) } } : bones;
const root = document.getElementById("app");
if (root) {
  play(root, scoresWith(count, every > 0 ? othersPlay(every) : undefined), {
    skin,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
}
