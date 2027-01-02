// The app for the specs about the focus: whatever can go or come while somebody has the focus there. It runs in a window of its own, and
// says there what a test can do with it. Nothing in it says where the focus goes.
import {
  bold,
  button,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  link,
  picture,
  row,
  screen,
  slider,
  text,
  title,
  toggle,
  type Words,
  words as said,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { sketch } from "@fitzzero/quickdraw-ui/sketch";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

export interface Person {
  readonly id: string;
  /** What somebody types in place of the name. */
  readonly draft?: string;
}
export interface State {
  /** Somebody looks for something. */
  readonly find: string;
  /** What the bar and the title are like: somebody only looks, or an answer is on its way, or they type. */
  readonly is: "shown" | "asking" | "changing" | "saving";
  readonly draft: string;
  readonly people: readonly Person[];
  /** The one that the menu is open for, or that the dialog asks about. */
  readonly menu: string | null;
  readonly sure: string | null;
  readonly why: string;
  /** Something above the list, which one can only send away. */
  readonly news: boolean;
  readonly thanks: boolean;
  /** Somebody is gone, and a text with links in it says so, in one of five ways. */
  readonly gone: readonly [who: string, how: number] | null;
  /** Each line of a talk has a link in it. */
  readonly isLinked: boolean;
  /** Which page of a long form it is, and what somebody has chosen there. */
  readonly step: number;
  readonly day: string;
  readonly ink: string;
  readonly loud: number | null;
  /** A list in which all that one can use is always there. */
  readonly things: readonly string[];
  /** What somebody has chosen for some of them, and for which one the server still thinks about that. */
  readonly sizes: Readonly<Record<string, string>>;
  readonly sizing: string | null;
  /** Above it, there is a field for many lines. */
  readonly isWriting: boolean;
  /** Below it, there is one to add something. */
  readonly say: string;
  /** Nobody can send anything right now. */
  readonly isSending: boolean;
  /** While an answer is on its way, one can stop it. */
  readonly canStop: boolean;
  /** A menu closes only when all else has changed the page. */
  readonly closesLast: boolean;
  /** Code wants to hear of Escape in a field, and when somebody has left it. */
  readonly listens: boolean;
  /** Nobody can type the title right now, or choose anything in the form. */
  readonly isOff: boolean;
  /** So many lines of a talk are there. Earlier ones come in above, and nobody can ask for more until they are there. */
  readonly lines: number;
  readonly isAsking: boolean;
  /** With a map, three places on it have a button, and code gives those a place that are in here. All others wait for one. */
  readonly spots: readonly string[] | null;
}
/** What the window has of it. */
export interface App {
  readonly set: (change: Partial<State>) => void;
  /** So many milliseconds go by before anything that somebody presses has changed the page. */
  after: number;
  /** Without an end to that, each answer waits here until a test gives it. */
  readonly answers: (() => void)[];
  /** All that code has heard, one after another. */
  readonly heard: string[];
  /** From now on, the page is in a shadow root, as in an app with style sheets of its own. */
  readonly moveIn: () => void;
}

const Desk = drawing({
  Desk: screen({
    Bar: row({
      Find: field("Find").rest,
      Tools: row.states({
        shown: { Share: link("Share"), Edit: button("Edit") },
        asking: { Stop: button("Stop") },
        changing: { Save: button("Save"), Cancel: button("Cancel") },
        saving: { Wait: text("One moment") },
      }),
      Mute: button("Mute"),
    }),
    News: row.onlyIn("news")({
      What: title("The chat has a new home."),
      Dismiss: button("Dismiss"),
    }),
    Thanks: text("Thanks for reading.").onlyIn("thanks"),
    Gone: text("Ada is gone.").example.onlyIn("gone"),
    Main: column.rest.states({
      shown: { Name: title("Night walk").example },
      changing: { "New name": field("Chat title") },
    }),
    People: column.high(260).scrolls({
      Person: row.many.high(56).states({
        shown: { Who: text("Ada").example.rest, More: button("More"), Remove: button("Remove") },
        changing: { "New one": field("Name").rest, Done: button("Done") },
      }),
      Empty: row.onlyIn("empty")({ Nobody: text("Nobody is here.").rest, Add: button("Add") }),
    }),
    Menu: column.wide(160).over("Desk").below("More")({
      Rename: button("Rename"),
      "Add one": button("Add one"),
      "Turn around": button("Turn around"),
      "Ask first": button("Ask first"),
    }),
    Sure: column.over("Desk").at("middle")({
      Ask: title("Are you sure?"),
      Why: field("Why"),
      Always: toggle("Always"),
      Yes: button("Yes"),
      No: button("No"),
    }),
  }),
  Form: screen({
    Steps: column.rest.scrolls.states({
      first: {
        Read: text.high(1200),
        Next: button("Next"),
      },
      second: {
        Mail: field("Mail"),
        // The device opens something for these. And no browser leaves the focus on a color, a field for files or a slider that is off.
        Day: field("Day").takes("date"),
        Ink: field("Ink").takes("color"),
        Photo: field("Photo").takes("picture"),
        Loud: slider,
        Rules: text.high(1200),
        Back: button("Back"),
        Finish: button("Finish"),
      },
    }),
  }),
  Shop: screen({
    About: row.states({
      shown: { Write: button("Write") },
      changing: { Note: field("Note").high(90).rest },
    }),
    Past: column.high(150).scrollsFromTheEnd({
      Earlier: button("Earlier"),
      Line: row.many({ Said: text("Hello").example }),
    }),
    Map: row.high(64).onlyIn("mapped")({
      Land: picture.rest,
      Spots: row({ Spot: button.many.placed }),
    }),
    Things: column.rest.scrolls({
      Thing: row.many({
        Count: field("Count").rest,
        Size: choice("Size").wide(80),
        Less: button("Less"),
      }),
    }),
    // As in a chat: it grows with the words, and there is nothing to send while it's empty.
    Talk: row({
      Say: field("One more").rest.linesUpTo(5),
      Keep: button("Keep").onlyIn("typed").at("bottom"),
      Send: button("Send").at("bottom"),
    }),
  }),
});

let state: State = {
  ...{
    find: "",
    is: "shown",
    draft: "",
    menu: null,
    sure: null,
    why: "",
    news: false,
    thanks: false,
    step: 0,
    day: "",
    ink: "",
    loud: null,
    things: [],
    sizes: {},
    sizing: null,
    isWriting: false,
    say: "",
    isSending: false,
  },
  people: "Ada Ben Cleo Dan Ella Finn Gia Hugo".split(" ").map((id) => ({ id })),
  ...{ canStop: false, closesLast: false, listens: true, isOff: false },
  ...{ gone: null, isLinked: false },
  ...{ lines: 0, isAsking: false, spots: null },
};
export const app: App = { set, after: 0, answers: [], heard: [], moveIn };
function set(change: Partial<State>): void {
  state = { ...state, ...change };
  playing.show(pageNow(state));
}
/** Asks the server first. */
function ask(name: string, then: (now: State) => Partial<State>): () => void {
  return () => {
    app.heard.push(name);
    const answer = (): void => set(then(state));
    if (app.after === Infinity) {
      app.answers.push(answer);
    } else if (app.after > 0) {
      setTimeout(answer, app.after);
    } else {
      answer();
    }
  };
}
const hear =
  (name: string, change: Partial<State> = {}) =>
  (): void => {
    app.heard.push(name);
    set(change);
  };
const withPerson =
  (id: string, change: Partial<Person> | null) =>
  (now: State): Partial<State> => ({
    people: now.people.flatMap((one) =>
      one.id === id ? (change ? [{ ...one, ...change }] : []) : [one],
    ),
  });
const bare =
  (id: string) =>
  (now: State): Partial<State> => ({
    people: now.people.map((one) => (one.id === id ? { id } : one)),
  });
const back = { is: "shown", draft: "" } as const;
const isIn = (people: State["people"], id: string): boolean => people.some((one) => one.id === id);
const withOneMore = ({ people }: State): Partial<State> => {
  const id = isIn(people, "Zoe") ? `Zoe ${app.heard.length}` : "Zoe";
  return { people: [...people, { id, draft: id }] };
};
const sent = ({ things, say }: State): Partial<State> => ({ things: [...things, say], say: "" });
const linesOf = (count: number): readonly { readonly id: number }[] =>
  Array.from({ length: count }, (_, at) => ({ id: count - at }));
const SPOTS = ["North", "South", "West"];
const mapOf = (spots: readonly string[]) => ({
  Land: sketch(
    "A map",
    (_, { place }) =>
      spots.forEach((name) => place("Spot", [60 + SPOTS.indexOf(name) * 110, 32], { id: name })),
    { key: spots.join() },
  ),
  Spot: each(SPOTS, (name) => ({ says: name, onPress: hear(`Spot ${name}`) })),
});
/** Both links can come and go, stand elsewhere in there, or lead elsewhere. */
function goneIn(who: string, how: number): string | Words {
  const again = ask("Undo", ({ people }) => ({ gone: null, people: [...people, { id: who }] }));
  const [undo, all] = [link("Undo", again), link("all", `#${who}`)];
  const ways = [
    said(who, " is gone. ", undo, "."),
    said(who, " is gone. ", undo, ", or see ", all, "."),
    said("See ", all, ". ", bold(who), " is gone. ", undo),
    said(all, " ", undo, " ", link("Why?", "#why")),
  ];
  return ways[how] ?? `${who} is gone.`;
}
/** As long as the server thinks about one, nobody can choose there. And without a size, a thing goes away. */
const sizeOf = (thing: string, { sizes, sizing }: State) => ({
  value: sizes[thing] ?? null,
  options: ["Small", "Large", "None"],
  onChoose:
    sizing === thing
      ? null
      : (size: string): void => {
          set({ sizing: thing });
          ask(`Size ${thing} ${size}`, (now) => ({
            sizing: null,
            ...(size === "None"
              ? { things: now.things.filter((one) => one !== thing) }
              : { sizes: { ...now.sizes, [thing]: size } }),
          }))();
        },
});
const earlier = (): void => {
  set({ isAsking: true });
  ask("Earlier", ({ lines }) => ({ lines: lines + 9, isAsking: false }))();
};
const shopWith = (all: State): Filled => {
  const { things, isWriting, draft, say, isSending, spots, ...now } = all;
  return fill(Desk, "Shop", {
    is: spots ? "mapped" : null,
    ...mapOf(spots ?? []),
    Earlier: now.isAsking ? null : earlier,
    Line: each(linesOf(now.lines), ({ id }) => ({
      Said: now.isLinked ? said(`Line ${id}, `, link("again", hear("again"))) : `Line ${id}`,
    })),
    Say: { value: say, onType: (words) => set({ say: words }), onEnter: ask("Enter", sent) },
    Send: say === "" || isSending ? null : ask("Send", sent),
    Talk: say === "" ? null : "typed",
    Keep: ask("Keep", sent),
    About: isWriting ? "changing" : "shown",
    // As for a longer one: what stands in the small field doesn't stay there.
    Write: () => {
      set({ say: "" });
      hear("Write", { isWriting: true, draft: "Tea is out.\nMilk as well." })();
    },
    Note: {
      value: draft,
      onType: (words) => set({ draft: words }),
      onEscape: hear("Escape note", { isWriting: false }),
    },
    Thing: each(things, (thing) => ({
      Count: { value: "1", onType: () => undefined, onLeave: hear(`left ${thing}`) },
      Size: sizeOf(thing, all),
      Less: hear(`Less ${thing}`),
    })),
  });
};
/** As long as one is on its way to the server, nobody can choose anything. */
const photo = (): void => {
  set({ isOff: true });
  ask("Photo", () => ({ isOff: false }))();
};
/** Whoever goes to the end of it is done here, and it goes away with its page. */
const loudAt = (one: number): void =>
  hear(`Loud ${one}`, { loud: one, step: one === 100 ? 1 : 2 })();
const formAt = ({ step, draft, day, ink, loud, isOff }: State): Filled =>
  fill(Desk, "Form", {
    Steps: step === 1 ? "first" : "second",
    ...{ Read: "Read all of this first.", Rules: "And all of that." },
    Next: ask("Next", () => ({ step: 2 })),
    Mail: { value: draft, onType: (words) => set({ draft: words }) },
    Day: { value: day, onType: isOff ? null : (one) => hear(`Day ${one}`, { day: one })() },
    Ink: { value: ink, onType: isOff ? null : (one) => hear(`Ink ${one}`, { ink: one })() },
    Photo: { onFiles: isOff ? null : photo },
    Loud: { value: loud, onChoose: isOff ? null : loudAt },
    Back: ask("Back", () => ({ step: 1 })),
    Finish: ask("Finish", () => ({ step: 0 })),
  });
const pageNow = (now: State): Filled =>
  now.things.length > 0 ? shopWith(now) : now.step > 0 ? formAt(now) : deskWith(now);
/** Whoever has found somebody can take them away with Enter. */
const findWith = ({ find }: State) => ({
  value: find,
  onType: (words: string): void => set({ find: words }),
  onEnter: (): void => set({ sure: find }),
});
/** What stands above the list for a while. */
const aboveOf = ({ news, thanks, gone }: State) => ({
  is: [
    ...(news ? (["news"] as const) : []),
    ...(thanks ? (["thanks"] as const) : []),
    ...(gone ? (["gone"] as const) : []),
  ],
  Gone: gone ? goneIn(...gone) : "",
});
function deskWith(now: State): Filled {
  const { is, draft, people, menu, sure, why, canStop, closesLast, listens } = now;
  return fill(Desk, "Desk", {
    ...aboveOf(now),
    Find: findWith(now),
    Tools: is,
    Share: "#share",
    Edit: () => {
      if (canStop) {
        set({ is: "asking" });
      }
      ask("Edit", () => ({ is: "changing", draft: "Night walk" }))();
    },
    Stop: ask("Stop", () => back),
    Save: ask("Save", () => back),
    Cancel: ask("Cancel", () => back),
    Mute: hear("Mute"),
    Dismiss: ask("Dismiss", () => ({ news: false })),
    Main: is === "changing" || is === "saving" ? "changing" : "shown",
    Name: "Night walk",
    "New name": {
      value: draft,
      onType: now.isOff ? null : (words) => set({ draft: words }),
      onEnter: ask("Enter", () => back),
      onEscape: hear("Escape", back),
      ...(listens && { onLeave: hear("left", back) }),
    },
    People: people.length === 0 ? "empty" : null,
    Person: each(people, ({ id, draft: words }) => ({
      is: words === undefined ? "shown" : "changing",
      Who: id,
      More: hear(`More ${id}`, { menu: id }),
      Remove: ask(`Remove ${id}`, withPerson(id, null)),
      "New one": {
        value: words ?? "",
        onType: (typed: string) => set(withPerson(id, { draft: typed })(state)),
        onLeave: hear(`left ${id}`),
      },
      Done: ask(`Done ${id}`, bare(id)),
    })),
    Add: ask("Add", () => ({ people: [{ id: "Zoe", draft: "Zoe" }] })),
    Menu:
      menu === null || !isIn(people, menu)
        ? null
        : {
            Rename: () => {
              set({ menu: null, find: "" });
              ask(`Rename ${menu}`, withPerson(menu, { draft: menu }))();
            },
            "Add one": () => {
              set({ menu: closesLast ? menu : null });
              ask("Add one", withOneMore)();
              set({ menu: null });
            },
            "Turn around": hear("Turn around", { menu: null, people: [...people].reverse() }),
            "Ask first": hear("Ask first", { menu: null, sure: menu }),
            onClose: () => set({ menu: null }),
          },
    Sure:
      sure === null || !isIn(people, sure)
        ? null
        : {
            Why: {
              value: why,
              onType: (words) => set({ why: words }),
              ...(listens && {
                onEscape: hear("Escape why", { why: "" }),
                onLeave: hear("left why"),
              }),
            },
            Always: { on: false, onToggle: hear("Always") },
            Yes: () => {
              set({ sure: null });
              ask(`Yes ${sure}`, withPerson(sure, null))();
            },
            No: hear("No", { sure: null }),
            onClose: hear("closed", { sure: null }),
          },
  });
}
const root = document.getElementById("app") as HTMLElement;
const playIn = (element: HTMLElement): Playing =>
  play(element, pageNow(state), { skin: bones, isPlain: root.hasAttribute("data-plain") });
let playing = playIn(root);
function moveIn(): void {
  playing.close();
  const element = document.createElement("div");
  element.style.height = "100%";
  root.attachShadow({ mode: "open" }).append(element);
  playing = playIn(element);
}
Object.assign(window, { app });
