// The app for picked.spec.ts: a trip with a few days, a time and a color. It says to a test what code has heard, and changes what a test
// wants to be changed.
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import { change } from "@fitzzero/quickdraw-ui/bones";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Trip: screen({
    "Start label": text("When does it begin?").for("Start"),
    Start: field("Choose a day").takes("date"),
    "Start mistake": text("That's too early.").for("Start").onlyIn("wrong"),
    Born: field("Your birthday").takes("birthday"),
    At: field("Choose a time").takes("time"),
    Ink: field("Choose a color").takes("color"),
    Name: field("Your name").takes("name"),
    Guests: column.rest.scrolls({
      Guest: row.many.high(56)({
        Who: text.wide(80),
        Comes: field("Comes on").takes("date").rest,
      }),
    }),
    Row: row({ Save: button("Save").rest, More: button("More") }),
    Menu: column.over("Trip").above("Row.More").at("right")({
      Until: field("Until").takes("date").wide(200),
      Done: button("Done"),
    }),
  }),
});
/** Somebody has changed the drawing while its page is open. */
const { tree: Changed } = change(Page, [
  { do: "set", box: "Trip.Start", facts: { high: 60 } },
  { do: "set", box: "Trip.Guests.Guest.Comes", facts: { takes: "time" } },
]) as unknown as { readonly tree: typeof Page };
export type Name = "start" | "born" | "at" | "ink" | "name" | "until";
export interface State extends Readonly<Record<Name, string>> {
  readonly guests: readonly string[];
  readonly comes: string;
  readonly least?: string | undefined;
  readonly most?: string | undefined;
  /** What stands in the first day in the place of the words that the drawing has. */
  readonly asks?: string | undefined;
  readonly wrong: boolean;
  /** The menu. */
  readonly isOpen: boolean;
  /** The page has the other drawing. */
  readonly isChanged: boolean;
  /** What code does with what somebody types: it takes that, or leaves it as it is, or nobody can type. */
  readonly does: "take" | "refuse" | "forget";
}
export interface App {
  readonly set: Setter<State>;
  /** All that code has heard since the last time that somebody asked, such as `start 2027-03-12`. */
  readonly heard: () => readonly string[];
  readonly setPlain: (isPlain: boolean) => void;
  /** The script comes to a page that a build has written. */
  readonly play: () => void;
}
/** What a test says before the page is there. `isAhead`: a build has written it, and its script takes a while. */
export interface Given {
  readonly start?: Partial<State>;
  readonly isAhead?: boolean;
}

const given = window as Given;
const heard: string[] = [];
const START: State = {
  ...{ start: "", born: "", at: "", ink: "", name: "", until: "", comes: "" },
  ...{ guests: [], wrong: false, isOpen: false, isChanged: false, does: "take" },
};
let now = START;
let set: Setter<State> | undefined;
const trip: Screen<State> = {
  start: () => ({ ...START, ...given.start }),
  show: (state, setter) => {
    [now, set] = [state, setter];
    const { least, most, asks, wrong, isOpen, isChanged, does, guests, comes } = state;
    const typed = (name: Name) => ({
      value: state[name],
      onType:
        does === "forget"
          ? null
          : (value: string) => {
              heard.push(`${name} ${value}`);
              if (does === "take") {
                setter(() => ({ [name]: value }));
              }
            },
      onEnter: () => heard.push(`${name} enter ${now[name]}`),
      onLeave: () => heard.push(`${name} left`),
    });
    const turn = (): void => setter(() => ({ isOpen: !isOpen }));
    return fill(isChanged ? Changed : Page, "Trip", {
      Start: { ...typed("start"), least, most, wrong, ...(asks && { says: asks }) },
      Born: typed("born"),
      At: typed("at"),
      Ink: typed("ink"),
      Name: typed("name"),
      Guest: each(
        guests,
        (who: string, value: string) => ({
          Who: who,
          Comes: { value, onType: (day: string) => heard.push(`${who} ${day}`) },
        }),
        comes,
      ),
      Save: () => heard.push(`save ${now.start}`),
      More: turn,
      Menu: isOpen ? { Until: typed("until"), Done: turn, onClose: turn } : null,
    });
  },
};

const root = document.getElementById("app") as HTMLElement;
const skin = withoutNames(bones);
let playing: Playing | undefined;
const app: App = {
  set: (next) => set?.(next),
  heard: () => heard.splice(0),
  setPlain: (isPlain) => playing?.setPlain(isPlain),
  play: () => {
    playing = play(root, trip, { skin, isPlain: root.hasAttribute("data-plain") });
  },
};
Object.assign(window, { app });
if (given.isAhead) {
  const { head, body } = write(
    trip.show(trip.start(), () => undefined),
    skin,
  );
  document.head.insertAdjacentHTML("beforeend", head);
  root.className = "qd";
  root.innerHTML = body;
} else {
  app.play();
}
