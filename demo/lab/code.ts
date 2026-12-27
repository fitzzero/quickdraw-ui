// The pages of the lab that have code behind them. They work like the real thing. All others show an
// example of what could stand there.
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { type Options, play, type Playing } from "@fitzzero/quickdraw-ui/web";
import { chatsWith, comeAndGo } from "../chats/screen";
import { plansWith } from "../menus/screen";
import { othersPlay, scoresWith } from "../scores/screen";
import { othersWrite, talkWith } from "../talk/screen";

export interface Code {
  /** What the page shows right now, also while it doesn't run. */
  readonly page: () => Filled;
  readonly run: (root: HTMLElement, options: Options) => Playing;
}
/** The lab starts a page again for each other look. So the state has to outlive the page here. */
function codeOf<S extends object>(screen: Screen<S>): Code {
  let last: S | undefined;
  const start = (): S => (last ??= screen.start());
  const kept: Screen<S> = {
    ...screen,
    start,
    show: (now, set) => {
      last = now;
      return screen.show(now, set);
    },
  };
  return {
    page: () => screen.show(start(), () => undefined),
    run: (root, options) => play(root, kept, options),
  };
}

/** With `?still` in the address nobody else does anything, and no picture comes, so that a test sees the same twice. */
const isStill = new URLSearchParams(location.search).has("still");
/** By the key of the page. */
export const CODE: Readonly<Record<string, Code>> = {
  "chats/Chats": codeOf(chatsWith(20, isStill ? undefined : comeAndGo(4000), !isStill && "faces")),
  "talk/Talk": codeOf(talkWith(30, isStill ? undefined : othersWrite(8000))),
  "menus/Plans": codeOf(plansWith(5)),
  "scores/High scores": codeOf(scoresWith(20, isStill ? undefined : othersPlay(1500))),
};
