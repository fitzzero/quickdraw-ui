// The app for lines.spec.ts: every kind of field for many lines, on a page for a desk and on one for a phone. It runs in a
// window of its own, and says there what a test can do with it.
import {
  button,
  column,
  drawing,
  each,
  field,
  type Fill,
  fill,
  type Filled,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { watch } from "@fitzzero/quickdraw-ui/checks";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import office from "../garden/office";
import quickdraw from "../garden/quickdraw";

export const LOOKS = { bones, office, quickdraw } as const;

/** `lines` says how many somebody has given to the last field by now. */
const talk = (lines: number) =>
  drawing({
    Desk: screen.row({
      Side: column.wide(300)({
        About: field("A few words about you, and then about your dragon").lines(6),
        Plan: field("Write a plan").high(100),
        Notes: field("Notes").rest,
        Off: field("Nobody writes here").lines(2).disabled,
      }),
      Main: column.rest({
        Heading: title("Talk"),
        Said: column.rest.scrolls({ Word: text.many }),
        Bar: row({
          Message: field("Write a message, and Enter sends it").rest.linesUpTo(5),
          Send: button("Send").at("bottom"),
        }),
        Name: field("Your name").lines(lines),
      }),
    }),
    Phone: screen({ Main: same("Desk.Main").rest, About: same("Desk.Side.About") }),
    // A long list, and at its end a field that grows.
    Form: screen({
      List: column.rest.scrolls({
        Line: text.many,
        Message: field("Write a message").linesUpTo(5),
        Save: button("Save"),
      }),
    }),
    // Notes, and the one that somebody has written in last is the first one.
    Notes: screen({
      All: column.rest.scrolls({ Note: row.many({ Words: field("Note").rest.linesUpTo(4) }) }),
    }),
    // Four at once, high enough for all that stands in them.
    Texts: screen.row({
      One: field("One").rest.high(676),
      Two: field("Two").rest.high(676),
      Three: field("Three").rest.high(676),
      Four: field("Four").rest.high(676),
    }),
  });
const [Talk, Higher] = [talk(1), talk(3)];

/** What stands in the fields, by their names. */
export type Values = Readonly<Record<"About" | "Plan" | "Notes" | "Message" | "Name", string>>;
export interface State extends Values {
  readonly isPhone: boolean;
  readonly said: readonly string[];
  /** Enter sends a message. Without that, it makes a new line. */
  readonly sends: boolean;
  /** Somebody has drawn the field for a name higher meanwhile. */
  readonly isHigher: boolean;
  /** Code has turned all fields off, as a chat does while there's no connection. */
  readonly isOff: boolean;
  /** With these, it's the page with four fields and nothing else. */
  readonly texts?: readonly string[];
  /** With this, it's the page with a list of so many lines, and a field at its end. */
  readonly form?: number;
  /** With these, it's the page with notes. */
  readonly notes?: readonly Note[];
}
export interface Note {
  readonly id: number;
  readonly words: string;
}
/** What the window has of it. */
export interface App {
  readonly set: (change: Partial<State>) => void;
  readonly now: () => State;
  /** How often code has heard of something that somebody typed. */
  heard: number;
  /** What is wrong with the page. */
  readonly wrong: string[];
  /** Leaves the drawing to the browser, or to the engine again. */
  readonly setPlain: (isPlain: boolean) => void;
  readonly wear: (look: keyof typeof LOOKS) => void;
}

const FIRST: State = {
  ...{ About: "", Plan: "", Notes: "", Message: "", Name: "" },
  ...{ isPhone: document.getElementById("app")?.clientWidth === 390, said: [], sends: true },
  ...{ isHigher: false, isOff: false },
};
let state = FIRST;
let set: App["set"] = () => undefined;
const own: Screen<State> = {
  start: () => FIRST,
  follow: (change) => {
    set = (to) => change(() => to);
    return () => undefined;
  },
  show: (now) => {
    state = now;
    return pageOf(now);
  },
};
/** Each of them goes to the top as soon as somebody writes in it. */
const notesOf = (notes: readonly Note[]): Filled =>
  fill(Talk, "Notes", {
    Note: each(notes, ({ id, words }) => ({
      Words: {
        value: words,
        onType: (now: string) =>
          set({ notes: [{ id, words: now }, ...notesNow().filter((one) => one.id !== id)] }),
      },
    })),
  });
const notesNow = (): readonly Note[] => state.notes ?? [];
function pageOf({ isPhone, said, sends, isHigher, isOff, texts, form, ...values }: State): Filled {
  const Now = isHigher ? Higher : Talk;
  if (values.notes) {
    return notesOf(values.notes);
  }
  if (texts) {
    const at = (number: number) => ({ value: texts[number] ?? "", onType: () => undefined });
    return fill(Talk, "Texts", { One: at(0), Two: at(1), Three: at(2), Four: at(3) });
  }
  const typed = (name: keyof Values) => ({
    value: values[name],
    onType: isOff
      ? null
      : (words: string) => {
          app.heard += 1;
          set({ [name]: words });
        },
  });
  if (form !== undefined) {
    const Line = each(
      Array.from({ length: form }, (_, id) => id),
      (id) => `Line ${id}`,
    );
    return fill(Talk, "Form", { Line, Message: typed("Message"), Save: null });
  }
  const send = (): void => set({ said: [...state.said, state.Message], Message: "" });
  const Main: Fill<typeof Talk, "Desk.Main"> = {
    Word: each(
      said.map((words, id) => ({ id, words })),
      ({ words }) => words,
    ),
    Message: { ...typed("Message"), ...(sends && { onEnter: send }) },
    Send: send,
    Name: typed("Name"),
  };
  return isPhone
    ? fill(Now, "Phone", { Main, About: typed("About") })
    : fill(Now, "Desk", {
        ...Main,
        ...{ About: typed("About"), Plan: typed("Plan"), Notes: typed("Notes") },
      });
}
const app: App = {
  ...{ heard: 0, wrong: [], now: () => state, set: (change) => set(change) },
  setPlain: (isPlain) => playing.setPlain(isPlain),
  wear: (look) => playing.wear(LOOKS[look]),
};
Object.assign(window, { app });
const root = document.getElementById("app") as HTMLElement;
/** Among other things, this says when the browser and the engine don't agree on where a box is. */
const checks = watch((what) => app.wrong.push(what));
const playing = play(root, own, {
  ...{ skin: bones, isPlain: root.hasAttribute("data-plain"), checks },
});
