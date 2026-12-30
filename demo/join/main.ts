// A form that runs: labels, mistakes, the right keys on a phone, and a password. In the address: `?in` is the page on which one
// signs in, `?plain` leaves the page to the browser, and `?names` shows the names of all boxes.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { join, signIn } from "./screen";

const asked = new URLSearchParams(location.search);
const root = document.getElementById("app");
/** A test changes what is true from out here. */
const open = <State extends object>(home: HTMLElement, screen: Screen<State>): void => {
  const follow = (set: Setter<State>) => {
    Object.assign(window, { set });
    return () => undefined;
  };
  play(
    home,
    { ...screen, follow },
    {
      skin: asked.has("names") ? bones : withoutNames(bones),
      isPlain: asked.has("plain"),
      checks: watch((what) => console.warn(what)),
    },
  );
};
if (root) {
  if (asked.has("in")) {
    open(root, signIn);
  } else {
    open(root, join);
  }
}
