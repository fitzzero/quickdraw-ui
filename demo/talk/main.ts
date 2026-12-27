// A chat, running. In the address: `?plain` leaves it to the browser, `?count=1000` is for more messages, and `?every=0`
// for others who write nothing. Else they do so every so many milliseconds. With `?after=300`, the server takes 300 of them
// to keep one's own message, and not 700. And with `?older=300`, it takes as many to find older ones.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { othersWrite, type State, talkWith } from "./screen";

const asked = new URLSearchParams(location.search);
const [count, every] = [Number(asked.get("count") ?? 30), Number(asked.get("every") ?? 5000)];
const after = asked.has("after") ? Number(asked.get("after")) : undefined;

const root = document.getElementById("app");
if (root) {
  const others = every > 0 ? othersWrite(every) : undefined;
  const talk: Screen<State> = {
    ...talkWith(count, undefined, after, Number(asked.get("older") ?? 0)),
    follow: (set) => {
      // The tests change the state by hand.
      Object.assign(window, { set });
      return others?.(set) ?? (() => undefined);
    },
  };
  const playing = play(root, talk, {
    skin: bones,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  Object.assign(window, { playing });
}
