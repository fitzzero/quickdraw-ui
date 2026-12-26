// The chat page, running. In the address: `?plain` leaves it to the browser, and `?count=300` is for more
// chats. `?every=5000` says how often somebody comes online or goes, in milliseconds, and 0 is never.
// `?shipped` leaves out what only helps while developing, as an app does that people use.
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import { play } from "@fitzzero/quickdraw-ui/web";
import { look } from "./look";
import { chatsWith, type State } from "./screen";

const asked = new URLSearchParams(location.search);

const [count, every] = [Number(asked.get("count") ?? 20), Number(asked.get("every") ?? 1500)];

/** Somebody comes online or goes. In an app, this comes from a server. */
function comeAndGo(set: Setter<State>): () => void {
  const timer = setInterval(() => {
    const who = Math.floor(Math.random() * 8);
    set(({ chats }) => ({
      chats: chats.map((chat, at) => (at === who ? { ...chat, isOnline: !chat.isOnline } : chat)),
    }));
  }, every);
  return () => clearInterval(timer);
}

const root = document.getElementById("app");
if (root) {
  play(root, chatsWith(count, every > 0 ? comeAndGo : undefined), {
    skin: look,
    isPlain: asked.has("plain"),
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
}
