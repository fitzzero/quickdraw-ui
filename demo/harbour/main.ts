// A harbour that somebody has made up, on three pages: what is there right now as a scene of glass, its power over time as a chart,
// and the same scene for a wall. One flies from one to the other. `?still` lets no new numbers come in, `?plain` leaves the
// page to the browser, and state.ts has all else that an address can say.
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import look from "./look";
import { QUARTERS } from "./numbers";
import { overviewOf, phoneOf, wallOf } from "./overview";
import { powerOf, powerPhoneOf } from "./power";
import { addressOf, type Does, type State, stateAt } from "./state";

/** For the browser tests. */
export interface Hatch {
  readonly playing: Playing;
  readonly now: () => State;
  readonly put: (state: Partial<State>) => void;
  readonly go: Does["go"];
}
/** New numbers come every two seconds, and a whole day plays in 18. */
const [BEAT, PLAYED] = [2000, 18_000];
/** So long nothing has to change before the address says so. Safari allows only a few changes in a while. */
const QUIET = 300;
const narrow = matchMedia("(max-width: 900px)");
const asked = new URLSearchParams(location.search);

let state = stateAt(location.search);
let set: Setter<State> = () => undefined;
let playing: Playing | undefined;
/** What the browser keeps with an address: where somebody is on that page, and how many pages of ours lie before it. */
interface Kept {
  readonly at?: ReturnType<Playing["place"]>;
  readonly steps: number;
}
const keptNow = (): Kept => ({ steps: 0, ...(history.state as Partial<Kept> | null) });
/** The address says where somebody is, with all that they have chosen there. */
function keep(): void {
  const kept: Kept = { ...keptNow(), ...(playing && { at: playing.place() }) };
  history.replaceState(kept, "", addressOf(state, location.search));
}
let later = 0;
function keepSoon(): void {
  clearTimeout(later);
  later = window.setTimeout(keep, QUIET);
}

function go(to: Partial<State>): void {
  clearTimeout(later);
  keep();
  state = { ...state, quarter: undefined, isAsked: false, ...to };
  history.pushState({ steps: keptNow().steps + 1 }, "", addressOf(state, location.search));
  playing?.show(harbour, { at: "start" });
}
/** The way in is the way out. Whoever has come from outside goes one step up. */
function back(): void {
  if (keptNow().steps > 0) {
    history.back();
  } else if (state.path.length > 1) {
    go({ path: state.path.slice(0, -1), view: {} });
  } else {
    go({ page: "harbour" });
  }
}
let day = 0;
/** Plays the last day, one quarter of an hour after the other. */
function playDay(isOn: boolean): void {
  clearInterval(day);
  set(() => ({ quarter: isOn ? 0 : undefined }));
  if (isOn) {
    const next = ({ quarter = 0 }: State): Partial<State> => ({ quarter: quarter + 1 });
    day = window.setInterval(() => {
      if (state.quarter === undefined || state.quarter >= QUARTERS) {
        playDay(false);
      } else {
        set(next);
      }
    }, PLAYED / QUARTERS);
  }
}

function show(now: State, own: Setter<State>): Filled {
  if (now !== state) {
    state = now;
    keepSoon();
  }
  const does: Does = { set: own, go, back, play: playDay };
  if (narrow.matches) {
    return now.page === "power" ? powerPhoneOf(now, does) : phoneOf(now, does);
  }
  return { harbour: overviewOf, power: powerOf, wall: wallOf }[now.page](now, does);
}
const harbour: Screen<State> = {
  start: () => state,
  show,
  follow: (own) => {
    set = own;
    const beat = asked.has("still")
      ? 0
      : window.setInterval(() => own(({ beat: last }) => ({ beat: last + 1 })), BEAT);
    return () => clearInterval(beat);
  },
};

const root = document.getElementById("app");
if (root) {
  playing = play(root, harbour, {
    ...{ skin: look, at: keptNow().at, isPlain: asked.has("plain") },
    checks: asked.has("shipped") ? undefined : watch((what) => console.warn(what)),
  });
  addEventListener("popstate", () => {
    clearTimeout(later);
    playDay(false);
    state = stateAt(location.search);
    playing?.show(harbour, { at: keptNow().at ?? "start" });
  });
  addEventListener("keydown", ({ key }) => {
    if (key === "Escape" && state.quarter !== undefined) {
      playDay(false);
    }
  });
  narrow.addEventListener("change", () => playing?.show(harbour));
  const hatch: Hatch = { playing, now: () => state, put: (next) => set(() => next), go };
  Object.assign(window, { hatch });
}
