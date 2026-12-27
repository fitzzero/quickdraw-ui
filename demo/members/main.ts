// The page with the people in a chat, running. In the address: `?plain` leaves it to the browser, and `?after=300` lets its
// server take so many milliseconds for every answer. `?shipped` leaves out what only helps while developing.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { membersWith } from "./screen";

const asked = new URLSearchParams(location.search);
const root = document.getElementById("app");
if (root) {
  const members = membersWith(Number(asked.get("after") ?? 0));
  play(
    root,
    {
      ...members,
      // The tests are somebody else, who changes the state from outside.
      follow: (set) => {
        Object.assign(window, { set });
        return () => undefined;
      },
    },
    {
      skin: bones,
      isPlain: asked.has("plain"),
      checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
    },
  );
}
