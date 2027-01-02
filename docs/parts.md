# Parts to take

Whatever nearly every app needs in its first week, drawn once and right: a list from a server, a question, a menu, the frame of an app. Take the lines of a part into your own drawing, and its functions into your own code. They're yours then, so change names and words as you like. On another page of your app, the same part is one line: `Question: same("Lists.Question")`. In the code, `../server` stands in for your own server: [this one](#a-server-to-begin-with) will do until you have it.

**[All of them run here](https://fitzzero.github.io/quickdraw-ui/parts/),** in the bones and in three other looks, with their code to copy. Whoever has a checkout finds them at http://localhost:3061/parts/ after `bun run dev`. With `&no` in the address, the server says no the first time, so one sees what happens then.

| You want to                                                                 | Take                                            |
| --------------------------------------------------------------------------- | ----------------------------------------------- |
| show what a server has, also while it's on its way and when it can't come   | [A list from a server](#a-list-from-a-server)   |
| ask before something goes for good                                          | [A question](#a-question)                       |
| let somebody make something new, or give it a name                          | [Something new](#something-new)                 |
| offer what one can do with a row                                            | [A menu](#a-menu)                               |
| hold all pages of an app together, on a desk and on a phone                 | [The frame of an app](#the-frame-of-an-app)     |
| let somebody choose how your app behaves                                    | [Settings](#settings)                           |
| have a button that only shows a sign, one with a number, or one that floats | [Buttons with a sign](#buttons-with-a-sign)     |
| begin a page with its name, a way back and a message                        | [The head of a page](#the-head-of-a-page)       |
| say why one doesn't see what one came for                                   | [Nothing here](#nothing-here)                   |
| switch between parts of one page                                            | [Tabs](#tabs)                                   |
| hide details in their place until somebody asks for them                    | [Something that folds](#something-that-folds)   |
| answer a list of questions, each in its own row                             | [Questions and answers](#questions-and-answers) |
| let somebody know something happened, and undo it                           | [A note](#a-note)                               |
| put words into the clipboard and say that it worked                         | [Copy](#copy)                                   |

- **Each part is a small app of its own,** in two files. Put both into a folder, and `play(element, app, { skin: withoutNames(bones) })` runs it, as [the small app](../README.md#use-it-in-an-app) in the README does.
- **What stands around a part is an example.** Below each heading, the text says which boxes are the part itself. In the code, those are the functions that end with `Of`, and all that they use. `app` at the end is the example.
- **What isn't in the code, the page does by itself:** keys, focus, what a screen reader says. That stands below each part. So don't write it again, and never a line for a key or a role.
- **Once a second page has the part,** two boxes have its name. So whatever names it says the whole address: `.to("Lists.Question", "closes")` in the drawing, and `Fill<typeof Drawing, "Lists.Question">` in the code. The compiler says where.
- **For how it looks,** the bones need nothing from you. `bones` alone also shows what each box is called, which only helps while somebody draws. [A look of your own](looks.md#a-look-of-your-own) says once how all buttons and all rows look, and gives the few that are special a line in `boxes`.

## A list from a server

Take it for whatever has to come first: people, letters, orders. When each row has several columns, take [a table](drawing.md#tables). When new entries come in by themselves, `follow` can hold [a line that stays open](data.md). The part is the box `List`.

`drawing.ts`:

```ts
import {
  button,
  column,
  drawing,
  link,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  People: screen.wide(390).high(844)({
    Heading: title("People"),
    List: column.rest.scrolls.states({
      filled: {
        Person: row.many({
          Face: picture.wide(44).high(44),
          Who: link.column.rest({
            Name: text("Ada Moss").example,
            About: text("Wrote an hour ago").example,
          }),
          Remove: button("Remove").at("right middle"),
        }),
      },
      loading: {
        Wait: text("One moment, please.").at("middle"),
      },
      empty: {
        Nobody: text("Nobody is here yet.").at("middle"),
        Invite: button("Invite somebody").at("middle"),
      },
      failed: {
        Sorry: text("They couldn't come.").at("middle"),
        Why: text("The server took too long.").example.at("middle"),
        Again: button("Try again").at("middle"),
      },
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { type Person, server } from "../server";
import Drawing from "./drawing";

interface State {
  /** Nobody knows them as long as they are on their way. */
  readonly people: readonly Person[] | undefined;
  /** Why they couldn't come. */
  readonly wrong: string | null;
}

async function load(set: Setter<State>): Promise<void> {
  set(() => ({ people: undefined, wrong: null }));
  try {
    const people = await server.people();
    set(() => ({ people }));
  } catch (error) {
    set(() => ({ wrong: error instanceof Error ? error.message : "It didn't say why." }));
  }
}
function stateOf({ people, wrong }: State): "filled" | "loading" | "empty" | "failed" {
  if (people) {
    return people.length > 0 ? "filled" : "empty";
  }
  return wrong === null ? "loading" : "failed";
}

const PersonRow = (
  { id, name, wrote }: Person,
  set: Setter<State>,
): Fill<typeof Drawing, "People.List.Person"> => ({
  Face: { src: null, letter: name },
  Who: { to: `#${id}`, says: `${name}, ${wrote}` },
  Name: name,
  About: wrote,
  Remove: {
    // Your server has to hear of it as well.
    onPress: () => set(({ people }) => ({ people: people?.filter((one) => one.id !== id) })),
    called: `Remove ${name}`,
  },
});
const listOf = (now: State, set: Setter<State>): Fill<typeof Drawing, "People"> => ({
  List: stateOf(now),
  Person: { ...each(now.people, PersonRow, set), says: "People" },
  Invite: () => load(set),
  Why: now.wrong ?? "",
  Again: () => load(set),
});

export const app: Screen<State> = {
  start: () => ({ people: undefined, wrong: null }),
  follow: (set) => {
    void load(set);
    return () => undefined;
  },
  show: (now, set) => fill(Drawing, "People", listOf(now, set)),
};
```

- **Only one of the four states is there at a time,** and `stateOf` says which one. [Data from a server](data.md) has the reasons for each step.
- **Whoever takes somebody away with the keyboard** goes on at the next row, and after the last one at "Invite somebody". After "Try again", the focus is on the first row, when it's there within two seconds.
- **One hears whose button it is:** "Remove Ada Moss". On the screen it only says "Remove". That comes from `called`. What `says` gives the link has all that one sees in it, so somebody can also press it by voice. And the whole list is called "People".
- **Until there's a photo, one sees a letter.** For a photo, `Face` gets `src: person.photo` as well.
- **A row that goes fades out,** and the ones below it glide up.
- **That they couldn't come, nobody hears by itself.** [What you say yourself](accessibility.md#what-you-say-yourself) has the two lines for that.
- **For more than 200 rows,** give them [a height](speed.md#long-lists).

## A question

Take it before something goes that nobody can bring back. When one can bring it back, don't ask: do it, and leave the way back open. For a question with a field, there's [Something new](#something-new). The part is the box `Question`, and it's there as long as `asked` isn't `null`.

`drawing.ts`:

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lists: screen.wide(390).high(844)({
    Heading: title("My lists"),
    List: row.many({
      Name: text("Groceries").example.rest,
      Delete: button("Delete").to("Question", "opens"),
    }),
    Question: column.wide(320).over("Lists").at("middle")({
      Ask: title("Delete “Groceries”?").example,
      Then: text("Nobody can bring it back."),
      Wrong: text("That didn't work. Try again.").onlyIn("wrong"),
      Answers: row.at("right")({
        Keep: button("Keep it").to("Question", "closes"),
        "Do it": button("Delete it").example.to("Question", "closes"),
      }),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { server } from "../server";
import Drawing from "./drawing";

interface State {
  readonly lists: readonly string[];
  /** Which one somebody wants to delete, and how that goes. */
  readonly asked: { readonly list: string; readonly is: "open" | "going" | "wrong" } | null;
}

function questionOf(
  { asked }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.Question"> | null {
  if (asked === null) {
    return null;
  }
  const { list, is } = asked;
  const close = (): void => set(() => ({ asked: null }));
  const go = async (): Promise<void> => {
    set(() => ({ asked: { list, is: "going" } }));
    try {
      await server.delete(list);
      set(({ lists }) => ({ lists: lists.filter((one) => one !== list), asked: null }));
    } catch {
      set(() => ({ asked: { list, is: "wrong" } }));
    }
  };
  const isGoing = is === "going";
  return {
    is: is === "wrong" ? "wrong" : null,
    Ask: `Delete “${list}”?`,
    Keep: isGoing ? null : close,
    "Do it": { says: isGoing ? "One moment…" : "Delete it", onPress: isGoing ? null : go },
    onClose: isGoing ? null : close,
  };
}

const ListRow = (list: string, set: Setter<State>): Fill<typeof Drawing, "List"> => ({
  Name: list,
  Delete: {
    onPress: () => set(() => ({ asked: { list, is: "open" } })),
    called: `Delete ${list}`,
  },
});

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], asked: null }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      List: { ...each(now.lists, ListRow, set), says: "My lists" },
      Question: questionOf(now, set),
    }),
};
```

- **The page below gets darker,** and nobody can use it meanwhile. The question is never larger than the window.
- **The focus goes to "Keep it",** so whoever presses Enter too soon loses nothing. Afterwards it's back at the button that has opened the question. When that is gone with its row, it's in the next one.
- **Escape closes it,** and so do a press beside it and the back button of an Android phone. All of that is `onClose`.
- **While the server has it,** all of that is `null`: nobody can press twice, or close it before the answer has come. When the server says no, "Delete it" has the focus again.
- **One hears that it's a dialog, and what it asks:** a dialog is called like its first title. That it didn't work, [your app says itself](accessibility.md#what-you-say-yourself).

## Something new

Take it for one thing that somebody has to say first, such as a name. For more than two or three fields, take a page. The part is the box `New one`.

`drawing.ts`:

```ts
import {
  button,
  column,
  drawing,
  field,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lists: screen.wide(390).high(844)({
    Head: row({
      Heading: title("My lists").rest,
      New: button("New list").to("New one", "opens"),
    }),
    List: text("Groceries").example.many,
    "New one": column.wide(320).over("Lists").at("middle")({
      Ask: title("A new list"),
      Name: field("What is it called?"),
      Wrong: text("There is one with that name already.").for("Name").onlyIn("wrong"),
      Answers: row.at("right")({
        Cancel: button("Cancel").to("New one", "closes"),
        Make: button("Make it").to("New one", "closes"),
      }),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly lists: readonly string[];
  /** What somebody types as the name of a new one, or null while nobody makes one. */
  readonly name: string | null;
  /** Another one is called like that already. */
  readonly isTaken: boolean;
}

function newOneOf(
  { name, isTaken }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.New one"> | null {
  if (name === null) {
    return null;
  }
  const list = name.trim();
  const close = (): void => set(() => ({ name: null, isTaken: false }));
  const make = (): void =>
    set(({ lists }) =>
      lists.includes(list) ? { isTaken: true } : { lists: [list, ...lists], name: null },
    );
  return {
    Name: {
      value: name,
      onType: (words) => set(() => ({ name: words, isTaken: false })),
      onEnter: () => (list === "" ? undefined : make()),
      wrong: isTaken,
    },
    Cancel: close,
    Make: list === "" ? null : make,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], name: null, isTaken: false }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      New: () => set(() => ({ name: "" })),
      List: { ...each(now.lists, (list) => list), says: "My lists" },
      "New one": newOneOf(now, set),
    }),
};
```

- **Whoever presses "New list" can type:** the field has the focus, and a phone opens its keys. The dialog ends where those begin. After "Make it" or Escape, the focus is on "New list" again.
- **Enter makes it,** and "Make it" is off as long as nobody has typed anything.
- **What went wrong stands below the field,** and the field keeps the focus. The sentence goes with the next letter, and whoever can't see it [hears it](accessibility.md#what-comes-by-itself). `wrong: isTaken` shows the words of the drawing. When your server knows better what is wrong, hand on its words: `wrong: answer.why`.
- **When your server has to say yes first,** wait for it as [A question](#a-question) does.

## A menu

Take it for what one can do with a row, or with a page. With only one or two of them, put the buttons right into the row. The part is the box `Menu`. One is enough for all rows: it opens at the button that somebody has pressed, and `menuOf` fills it for that row.

`drawing.ts`:

```ts
import {
  button,
  column,
  drawing,
  link,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Letters: screen.wide(390).high(844)({
    Heading: title("Letters"),
    Letter: row.many({
      From: text("Ada Moss").example.rest,
      More: button("⋯").to("Menu", "opens"),
    }),
    Menu: column.wide(220).over("Letters").at("right").below("More")({
      Read: link("Read"),
      Keep: button("Keep it on top").to("Menu", "closes"),
      Delete: button("Delete").to("Menu", "closes"),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Letter {
  readonly id: string;
  readonly from: string;
}
interface State {
  readonly letters: readonly Letter[];
  /** The `id` of the one whose menu is open. One menu is enough for all rows. */
  readonly open: string | null;
}

function menuOf(
  { letters, open }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Letters.Menu"> | null {
  const letter = letters.find(({ id }) => id === open);
  if (!letter) {
    return null;
  }
  const others = letters.filter((one) => one !== letter);
  return {
    Read: `#${letter.id}`,
    // The first one is there already.
    Keep:
      letter === letters[0]
        ? null
        : () => set(() => ({ letters: [letter, ...others], open: null })),
    Delete: () => set(() => ({ letters: others, open: null })),
    onClose: () => set(() => ({ open: null })),
  };
}
const LetterRow = ({ id, from }: Letter, set: Setter<State>): Fill<typeof Drawing, "Letter"> => ({
  From: from,
  More: {
    onPress: () => set(() => ({ open: id })),
    called: `More for ${from}`,
  },
});

export const app: Screen<State> = {
  start: () => ({
    letters: [
      { id: "ada", from: "Ada Moss" },
      { id: "ben", from: "Ben Hale" },
      { id: "cleo", from: "Cleo Finn" },
    ],
    open: null,
  }),
  show: (now, set) =>
    fill(Drawing, "Letters", {
      Letter: { ...each(now.letters, LetterRow, set), says: "Letters" },
      Menu: menuOf(now, set),
    }),
};
```

- **It stands below its button,** or above it where there's no room, and goes along when somebody scrolls.
- **Whoever opens it with the keyboard is in it.** The arrow keys, Home and End go through it, and Tab leaves it behind the last one.
- **Escape closes it,** and the focus is back at its button. A press beside it closes it as well, and so does a second one on the button.
- **One hears whose menu it is,** and whether it's open: "More for Ada Moss, expanded".
- **What nobody can use right now is `null`.** It stays in its place, so nobody has to search for the others.
- **Before "Delete" takes something away for good,** open [A question](#a-question).

## The frame of an app

Take it once for all of your pages: a side bar with the ways through your app, and a bar with the name of the page. A phone has the side bar in a drawer. All of it is the part, and only what stands in `Main` is an example. On your other pages, it's `Sidebar: same("Ships.Sidebar")`.

`drawing.ts`:

```ts
import {
  button,
  column,
  drawing,
  link,
  picture,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Ships: screen.row.wide(1280).high(800)({
    Sidebar: column.wide(240)({
      Brand: text("Harbour"),
      Nav: column.rest.scrolls({
        Ships: link("Ships"),
        Cargo: link("Cargo"),
        People: link("People"),
      }),
      Me: button.row.to(
        "Ships.My menu",
        "opens",
      )({
        Face: picture.wide(36).high(36),
        "My name": text("Ada Moss").example.at("left middle"),
      }),
    }),
    Page: column.rest({
      Header: row.high(56)({
        Where: title("Ships").example.rest,
        New: button("New ship").at("right middle"),
      }),
      Main: column.rest.scrolls({
        Words: text("Here stands what this page is about.").example,
      }),
    }),
    "My menu": column.wide(200).over("Ships").above("Me")({
      Account: link("Account"),
      Leave: button("Sign out").to("Ships.My menu", "closes"),
    }),
  }),

  "Ships phone": screen.wide(390).high(844)({
    Header: row.high(56)({
      "Open menu": button("☰").to("Ships phone.Sidebar", "opens"),
      Where: title("Ships").example.rest,
      New: button("+"),
    }),
    Main: same("Ships.Main"),
    Sidebar: same("Ships.Sidebar").over("Ships phone").at("left"),
    "My menu": same("Ships.My menu"),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill, type Link } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const PAGES = ["Ships", "Cargo", "People", "Account"] as const;
type Page = (typeof PAGES)[number];
interface State {
  readonly at: Page;
  /** A phone has the side bar in a drawer. */
  readonly isPhone: boolean;
  readonly isDrawer: boolean;
  readonly isMenu: boolean;
}

const linkTo = (page: Page, at: Page): Link => ({ to: `#${page}`, on: page === at });
const sidebarOf = ({ at }: State, set: Setter<State>): Fill<typeof Drawing, "Ships.Sidebar"> => ({
  Ships: linkTo("Ships", at),
  Cargo: linkTo("Cargo", at),
  People: linkTo("People", at),
  Me: { onPress: () => set(() => ({ isMenu: true })), says: "Ada Moss, my account" },
  Face: { src: null, letter: "Ada" },
  "My name": "Ada Moss",
});
function myMenuOf(
  { at, isMenu }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Ships.My menu"> | null {
  const close = (): void => set(() => ({ isMenu: false }));
  // Your app also signs them out.
  return isMenu ? { Account: linkTo("Account", at), Leave: close, onClose: close } : null;
}
const deskOf = (now: State, set: Setter<State>): Fill<typeof Drawing, "Ships"> => ({
  ...sidebarOf(now, set),
  Where: now.at,
  New: () => undefined,
  ...mainOf(now),
  "My menu": myMenuOf(now, set),
});
function phoneOf(now: State, set: Setter<State>): Fill<typeof Drawing, "Ships phone"> {
  const close = (): void => set(() => ({ isDrawer: false, isMenu: false }));
  return {
    "Open menu": () => set(() => ({ isDrawer: true })),
    Where: now.at,
    New: { onPress: () => undefined, called: "New ship" },
    Main: mainOf(now),
    Sidebar: now.isDrawer ? { ...sidebarOf(now, set), onClose: close } : null,
    "My menu": myMenuOf(now, set),
  };
}

const mainOf = ({ at }: State): Fill<typeof Drawing, "Ships.Main"> => ({
  Words: `Here is the page “${at}”.`,
});

export const app: Screen<State> = {
  start: () => ({ at: "Ships", isPhone: false, isDrawer: false, isMenu: false }),
  follow: (set) => {
    const narrow = matchMedia("(max-width: 700px)");
    const tell = (): void => {
      const at = PAGES.find((page) => location.hash === `#${page}`) ?? "Ships";
      set(() => ({ at, isPhone: narrow.matches, isDrawer: false, isMenu: false }));
    };
    tell();
    addEventListener("hashchange", tell);
    narrow.addEventListener("change", tell);
    return () => {
      removeEventListener("hashchange", tell);
      narrow.removeEventListener("change", tell);
    };
  },
  show: (now, set) =>
    now.isPhone
      ? fill(Drawing, "Ships phone", phoneOf(now, set))
      : fill(Drawing, "Ships", deskOf(now, set)),
};
```

- **What both have is drawn once.** On a phone, `Main`, `Sidebar` and `My menu` are the same parts, so what you add to one is there in both.
- **With [`pages`](pages.md),** you need no `follow`. That says at which address one is and how wide the window is, and it writes the links.
- **The drawer is a dialog:** the page below it gets darker, the focus goes into it and back to "Open menu", and Escape or a press beside it closes it. When the menu in it is open, Escape closes that one first.
- **`Nav`, `Header` and `Main` are more than names:** a screen reader goes [straight to each of them](drawing.md#names-and-addresses). And of the three links, one hears which page one is on.
- **"☰" is called "Open menu",** like its box. On a phone, "+" is called "New ship", because code says so. And the button with somebody's name is called "Ada Moss, my account": first what one sees, and then what it's for.
- **Whoever presses the link of the page that they're on** changes no address, and a link tells code nothing. So the drawer stays open then. With `pages`, that page begins anew.

## Settings

Take it for whatever somebody sets once and keeps. A switch counts at once, so there's no "Save". When there are more than two or three groups, give each a page of its own. All of the page is the part.

`drawing.ts`:

```ts
import {
  button,
  column,
  drawing,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Settings: screen.scrolls.wide(390).high(844)({
    Heading: title("Settings"),
    Messages: column({
      "About them": title("Messages"),
      Sounds: toggle("A sound for each one"),
      Night: toggle("Quiet at night"),
      When: text("From ten in the evening until seven."),
    }),
    Account: column({
      "About me": title("Account"),
      Email: row({
        "What it is": text("Email").rest,
        Address: text("ada@example.com").example,
      }),
      Devices: row({
        Where: column.rest({
          "My devices": text("Signed in on two other devices").example,
          Last: text("The last one an hour ago").example,
        }),
        Out: button("Sign out there").at("right middle"),
      }),
    }),
    "No way back": column({
      Careful: title("Delete my account"),
      "What goes": text("All your lists go with it, and nobody can bring them back."),
      Delete: button("Delete it").at("left"),
    }),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly hasSounds: boolean;
  readonly isQuiet: boolean;
  /** On so many other devices somebody is signed in. */
  readonly others: number;
}

function settingsOf(
  { hasSounds, isQuiet, others }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Settings"> {
  const isAlone = others === 0;
  return {
    Sounds: { on: hasSounds, onToggle: (on) => set(() => ({ hasSounds: on })) },
    Night: { on: isQuiet, onToggle: (on) => set(() => ({ isQuiet: on })) },
    Address: "ada@example.com",
    "My devices": isAlone
      ? "Signed in here only"
      : `Signed in on ${others} other ${others === 1 ? "device" : "devices"}`,
    Last: isAlone ? "Right now" : "The last one an hour ago",
    Out: isAlone ? null : () => set(() => ({ others: 0 })),
    // Before anything goes for good, ask: see "A question".
    Delete: () => undefined,
  };
}

export const app: Screen<State> = {
  start: () => ({ hasSounds: true, isQuiet: false, others: 2 }),
  show: (now, set) => fill(Drawing, "Settings", settingsOf(now, set)),
};
```

- **One can press the words of a switch as well,** and one hears whether it's on.
- **"Sign out there" is off once no other device is left.** Whoever has just pressed it with the keyboard goes on from right there. "Sign out" alone could also mean the device that they're holding.
- **Each group begins with a title,** so a screen reader goes from one to the next.
- **"Delete it" does nothing here yet.** Ask first, with [A question](#a-question).

## Buttons with a sign

Take them where everybody knows the sign, and where there's no room for a word. A word is clearer, also for whoever sees it. The part is `Find`, `News` and `Add a photo`: one alone, one with a number, and one that floats.

`drawing.ts`:

```ts
import {
  box,
  button,
  column,
  drawing,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Photos: screen.wide(390).high(844)({
    Bar: row({
      Heading: title("Photos").rest,
      Find: button("⌕"),
      News: button.row({
        Bell: text("✉").wide(20).at("middle"),
        "How many": text("3").example.onlyIn("with news"),
      }),
    }),
    Album: column.rest.scrolls({
      Photo: picture.many.high(200),
      Room: box.high(72),
    }),
    "Add a photo": button("+").over("Album").at("bottom right"),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Photo {
  readonly id: number;
  readonly says: string;
}
interface State {
  readonly photos: readonly Photo[];
  /** So much has happened since somebody has looked. */
  readonly news: number;
}

const signsOf = ({ news }: State, set: Setter<State>) => ({
  Find: () => undefined,
  News: {
    is: news > 0 ? ("with news" as const) : null,
    onPress: () => set(() => ({ news: 0 })),
    // A sign says nothing to whoever can't see it, and a number alone says little.
    says: news > 0 ? `News, ${news} new` : "News",
  },
  "How many": `${news}`,
  "Add a photo": () =>
    set(({ photos }) => ({ photos: [{ id: photos.length + 1, says: "New" }, ...photos] })),
});

const PhotoRow = ({ says }: Photo): Fill<typeof Drawing, "Photo"> => ({ src: null, says });

export const app: Screen<State> = {
  start: () => ({
    photos: [
      { id: 1, says: "Harbour" },
      { id: 2, says: "Lamp" },
    ],
    news: 3,
  }),
  show: (now, set) =>
    fill(Drawing, "Photos", {
      ...signsOf(now, set),
      Photo: { ...each(now.photos, PhotoRow), says: "Photos" },
    }),
};
```

- **A sign says nothing to whoever can't see it.** So one hears the name of the box, "Find" and "Add a photo", or what code says: "News, 3 new".
- **"Add a photo" lies over the album,** and stays while that scrolls. `Room` is a bit higher than the button. So whoever scrolls to the end sees all of the last photo.
- **In a look of your own, two of them need a line in `boxes`.** `News` holds other boxes, so [it has the room and the corners of a row](looks.md#where-a-look-says-something). And when one can see through your buttons, the one that floats needs a `fill`.

## The head of a page

Take it for a page about one thing: the way back, its name, what one can do with it, and below that a message. When something has changed elsewhere, show the message first. Nobody likes it when a page changes while they read it. The part is `Back`, `Head` and `Message`, and `Main` is where your page goes on.

`drawing.ts`:

```ts
import {
  box,
  button,
  column,
  drawing,
  link,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Trip: screen.wide(390).high(844)({
    Back: link("‹ All trips"),
    Head: row({
      What: column.rest({
        Name: title("Weekend trip").example,
        About: text("Three days, five people").example,
      }),
      Edit: button("Edit").at("right middle"),
    }),
    Message: row.onlyIn("with news")({
      Says: text("Somebody else has changed this trip.").example.rest,
      Show: button("Show it").at("right middle"),
    }),
    Main: box.rest,
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly people: number;
  /** Somebody else has changed it, and this page doesn't show that yet. */
  readonly news: string | null;
}

const headOf = ({ people, news }: State, set: Setter<State>): Fill<typeof Drawing, "Trip"> => ({
  is: news === null ? null : "with news",
  Back: "#trips",
  Name: "Weekend trip",
  About: `Three days, ${people} people`,
  Edit: () => undefined,
  Says: news ?? "",
  Show: () => set((now) => ({ people: now.people + 2, news: null })),
});

export const app: Screen<State> = {
  start: () => ({ people: 5, news: "Ben has added two people." }),
  show: (now, set) => fill(Drawing, "Trip", headOf(now, set)),
};
```

- **The message only takes room while it's there:** it's in a state of its own, "with news", and `is` says whether that's so.
- **The first title is the name of the page,** also for whoever goes from title to title with a screen reader.
- **A message in the page isn't read out by itself.** [A note that lies on top](drawing.md#what-lies-on-top) is, so take that for what somebody has to hear at once.

## Nothing here

Take it when somebody doesn't see what they came for: there is no such page, they're signed out, or it isn't open to them. Each says so in its title, and has one way on. When a list is empty, that's no matter for a page: [A list from a server](#a-list-from-a-server) has it. The part is the box `Main`.

`drawing.ts`:

```ts
import { button, column, drawing, link, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Nothing: screen.wide(390).high(844)({
    Main: column.at("middle").states({
      "not found": {
        "No such page": title("There is no such page").at("middle"),
        Moved: text("It may have moved, or it's gone.").at("middle"),
        Home: link("Home").at("middle"),
      },
      "signed out": {
        "Who are you": title("Sign in to see this").at("middle"),
        In: button("Sign in").at("middle"),
      },
      "not allowed": {
        "Not for you": title("This isn't open to you").at("middle"),
        Whom: text("Ask Ada to let you in.").example.at("middle"),
        Ask: button("Ask to come in").at("middle"),
      },
    }),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  /** Why somebody doesn't see what they came for. */
  readonly why: "not found" | "signed out" | "not allowed";
}

const nothingOf = ({ why }: State, set: Setter<State>): Fill<typeof Drawing, "Nothing"> => ({
  Main: why,
  Home: "#home",
  In: () => set(() => ({ why: "not allowed" })),
  Whom: "Ask Ada to let you in.",
  Ask: () => location.assign("#"),
});

export const app: Screen<State> = {
  start: () => ({ why: "not found" }),
  // In your app, the address and the server say why. Here, "Home" wants to know who one is.
  follow: (set) => {
    const tell = (): void =>
      set(() => ({ why: location.hash === "#home" ? "signed out" : "not found" }));
    tell();
    addEventListener("hashchange", tell);
    return () => removeEventListener("hashchange", tell);
  },
  show: (now, set) => fill(Drawing, "Nothing", nothingOf(now, set)),
};
```

- **With [`pages`](pages.md),** that's what `nowhere` shows, and any page can show it in its place when somebody is signed out.
- **Whoever goes on with the keyboard** has the focus on the next button, wherever a press leads.
- **Each of the three titles is the main one of the page** while it's there.

## Tabs

Take them when one page has two or three parts that belong to the same thing, and nobody needs two of them at once. When each part has an address of its own, take `link`s as in [The frame of an app](#the-frame-of-an-app). When somebody picks a value for a form instead of switching what one sees, take [`choice.row`](forms.md#every-input). The part is `Ways` and `Pane`.

`drawing.ts`:

```ts
import {
  button,
  column,
  drawing,
  field,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Settings: screen.wide(390).high(844)({
    Heading: title("Account"),
    Ways: row({
      Mine: button("Mine").to("My name", "shows"),
      Team: button("Team").to("Members", "shows"),
      Plan: button("Plan").to("Current plan", "shows"),
    }),
    Pane: column.rest.scrolls.states({
      mine: {
        "Name label": text("Your name").for("My name"),
        "My name": field("Ada Moss").takes("name"),
      },
      team: {
        Members: text("Five people share this place.").example,
        Invite: button("Invite somebody").at("left"),
      },
      plan: {
        "Current plan": text("Free for up to ten people."),
      },
    }),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

type Tab = "mine" | "team" | "plan";
interface State {
  readonly tab: Tab;
  readonly name: string;
  readonly people: number;
}

function tabsOf(
  { tab }: State,
  show: (next: Tab) => void,
): Pick<Fill<typeof Drawing, "Settings">, "Mine" | "Team" | "Plan" | "Pane"> {
  return {
    Mine: () => show("mine"),
    Team: () => show("team"),
    Plan: () => show("plan"),
    Pane: tab,
  };
}

export const app: Screen<State> = {
  start: () => ({ tab: "mine", name: "Ada Moss", people: 5 }),
  show: (now, set) =>
    fill(Drawing, "Settings", {
      ...tabsOf(now, (tab) => set(() => ({ tab }))),
      "My name": { value: now.name, onType: (name) => set(() => ({ name })) },
      Members: `${now.people} people share this place.`,
      Invite: () => set(({ people }) => ({ people: people + 1 })),
    }),
};
```

- **The arrows in `Ways` make them tabs.** The button of what one sees is `on` by itself (when code says something else with `on`, that counts). Tab stops once at the row, and Left, Right, Home and End switch tabs at once.
- **With [`pages`](pages.md),** write `Page<Shared, "/settings?tab">` and pass `(tab) => step(() => ({ tab }))` to `tabsOf` so Back in the browser steps back through the tabs.
- **When there can be more tabs than fit on a phone,** draw `Ways: row.scrolls({ ... })`. The chosen tab scrolls into sight by itself, when the page opens and whenever another tab is chosen.

## Something that folds

Take it for details that only some people want to read, right where they belong on the page. When something needs a decision first, take [A question](#a-question). The part is `More` and `Breakdown`.

`drawing.ts`:

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Order: screen.scrolls.wide(390).high(844)({
    Heading: title("Your berth"),
    Summary: text("Two nights at the north pier, $48."),
    More: button("How the price is made").at("left").to("Breakdown", "unfolds"),
    Breakdown: column.onlyIn("open")({
      Nights: row({
        "What it is": text("Two nights").rest,
        Amount: text("$42"),
      }),
      Harbour: row({
        "Harbour fee": text("Harbour fee").rest,
        Fee: text("$6"),
      }),
    }),
    Book: button("Book this berth"),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly isOpen: boolean;
  readonly isBooked: boolean;
}

const foldOf = (
  isOpen: boolean,
  turn: () => void,
): Pick<Fill<typeof Drawing, "Order">, "is" | "More"> => ({
  is: isOpen ? "open" : null,
  More: turn,
});

export const app: Screen<State> = {
  start: () => ({ isOpen: false, isBooked: false }),
  show: ({ isOpen, isBooked }, set: Setter<State>) =>
    fill(Drawing, "Order", {
      ...foldOf(isOpen, () => set((now) => ({ isOpen: !now.isOpen }))),
      Book: isBooked ? { says: "Booked", onPress: null } : () => set(() => ({ isBooked: true })),
    }),
};
```

- **`.to("Breakdown", "unfolds")` tells a screen reader whether `Breakdown` is open,** and which part of the page belongs to the button.
- **It takes room only while it's open,** and what stands below it moves down without leaving the focus anywhere else.

## Questions and answers

Take it for a list of questions where each row unfolds its own answer, and opening one leaves the others as they were. The part is `List`.

`drawing.ts`:

```ts
import { button, column, drawing, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Help: screen.wide(390).high(844)({
    Heading: title("Questions"),
    List: column.rest.scrolls({
      Entry: column.many({
        Question: button("What does it cost?").example.to("Answer", "unfolds"),
        Answer: text("Nothing for up to ten people.").example.onlyIn("open"),
      }),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Entry {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly isOpen: boolean;
}
interface State {
  readonly entries: readonly Entry[];
}

const EntryRow = (
  { id, question, answer, isOpen }: Entry,
  set: Setter<State>,
): Fill<typeof Drawing, "Help.List.Entry"> => ({
  is: isOpen ? "open" : null,
  Question: {
    says: question,
    onPress: () =>
      set(({ entries }) => ({
        entries: entries.map((one) => (one.id === id ? { ...one, isOpen: !one.isOpen } : one)),
      })),
  },
  Answer: answer,
});

export const app: Screen<State> = {
  start: () => ({
    entries: [
      {
        id: "cost",
        question: "What does it cost?",
        answer: "Nothing for up to ten people.",
        isOpen: false,
      },
      {
        id: "leave",
        question: "Can we take our lists with us?",
        answer: "Yes, as a file at any time.",
        isOpen: false,
      },
      {
        id: "phone",
        question: "Does it run on a phone?",
        answer: "In every browser, without an install.",
        isOpen: false,
      },
    ],
  }),
  show: (now, set) =>
    fill(Drawing, "Help", {
      Entry: { ...each(now.entries, EntryRow, set), says: "Questions" },
    }),
};
```

- **In a `.many` list, each row connects its own `Question` to its own `Answer`.** You write no IDs and no attributes for it.
- **Several answers can stay open at once,** so somebody can compare two of them.

## A note

Take it to say that something worked, such as "Saved", or that something was removed with a chance to undo it. Several stand above each other at the corner, and glide into place when one goes. The part is `Note`.

`drawing.ts`:

```ts
import { button, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lists: screen.wide(390).high(844)({
    Head: row({
      Heading: title("My lists").rest,
      Save: button("Save"),
    }),
    List: row.many({
      Name: text("Groceries").example.rest,
      Remove: button("Remove").at("right middle"),
    }),
    Note: row.many.over("Lists").at("bottom right")({
      Says: text("Saved").example.rest,
      Undo: button("Undo").at("right middle").onlyIn("undo"),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Note {
  readonly id: number;
  readonly says: string;
  readonly undo?: (() => void) | undefined;
}
interface State {
  readonly lists: readonly string[];
  readonly notes: readonly Note[];
  readonly next: number;
}

const dropNote = (set: Setter<State>, id: number): void =>
  set(({ notes }) => ({ notes: notes.filter((one) => one.id !== id) }));

const addNote = (set: Setter<State>, says: string, undo?: () => void): void =>
  set(({ notes, next }) => ({ notes: [...notes, { id: next, says, undo }], next: next + 1 }));

const NoteRow = (
  { id, says, undo }: Note,
  set: Setter<State>,
): Fill<typeof Drawing, "Lists.Note"> => ({
  is: undo ? "undo" : null,
  Says: says,
  Undo: undo
    ? () => {
        undo();
        dropNote(set, id);
      }
    : undefined,
  onRead: () => dropNote(set, id),
});

const notesOf = (
  { notes }: State,
  set: Setter<State>,
): Pick<Fill<typeof Drawing, "Lists">, "Note"> => ({
  Note: { ...each(notes, NoteRow, set), says: "Notes" },
});

const ListRow = (list: string, set: Setter<State>): Fill<typeof Drawing, "List"> => ({
  Name: list,
  Remove: {
    called: `Remove ${list}`,
    onPress: () =>
      set(({ lists, notes, next }) => {
        const at = lists.indexOf(list);
        if (at < 0) {
          return {};
        }
        const undo = (): void =>
          set(({ lists: now }) =>
            now.includes(list) ? {} : { lists: [...now.slice(0, at), list, ...now.slice(at)] },
          );
        return {
          lists: lists.filter((one) => one !== list),
          notes: [...notes, { id: next, says: `“${list}” removed`, undo }],
          next: next + 1,
        };
      }),
  },
});

export const app: Screen<State> = {
  start: () => ({ lists: ["Groceries", "Books"], notes: [], next: 1 }),
  show: (now, set) =>
    fill(Drawing, "Lists", {
      Save: () => addNote(set, "Saved"),
      List: { ...each(now.lists, ListRow, set), says: "My lists" },
      ...notesOf(now, set),
    }),
};
```

- **`onRead` runs once after somebody has had time to read the words:** 3 seconds plus 60 milliseconds per letter (3.3 seconds for "Saved"), and at least 20 seconds when the note holds something pressable such as "Undo" or a link. Code takes the note away there.
- **The clock stands still and begins anew** while a mouse or a finger rests on any note, while the keyboard focus is inside any note, while a dialog lies in front, or while the tab is out of sight.
- **Leave `onRead` out** for a note that stays until things change on their own, such as "Reconnecting…".
- **With `Ships: screen.row` from [The frame of an app](#the-frame-of-an-app),** place `Note` `.over("Page")` instead of `.over("Ships")` so the notes stack above each other instead of side by side.

## Copy

Take it for a button that puts words into the clipboard and says "Copied" for a moment without a timer of your own. The part is `Invite.Share.Copy`.

`drawing.ts`:

```ts
import { button, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Invite: screen.wide(390).high(844)({
    Heading: title("Invite somebody"),
    About: text("Anybody with this link can read the list."),
    Share: row({
      Link: text("https://lists.example/groceries").example.rest,
      Copy: button("Copy the link").at("right middle"),
    }),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly link: string;
  readonly isCopied: boolean;
}

function copyOf(
  { link, isCopied }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Invite.Share.Copy"> {
  return {
    says: isCopied ? "Copied" : "Copy the link",
    onPress: () => {
      // Without `https`, there's no clipboard, and somebody can refuse it.
      void navigator.clipboard?.writeText(link).then(
        () => set(() => ({ isCopied: true })),
        () => undefined,
      );
    },
    ...(isCopied && { onRead: () => set(() => ({ isCopied: false })) }),
  };
}

export const app: Screen<State> = {
  start: () => ({ link: "https://lists.example/groceries", isCopied: false }),
  show: (now, set) =>
    fill(Drawing, "Invite", {
      Link: now.link,
      Copy: copyOf(now, set),
    }),
};
```

- **While the button carries `onRead`,** a screen reader hears "Copied" once, and `onRead` runs once after reading time (about 3.4 seconds for "Copied") to set the button back to "Copy the link". Once `onRead` is gone, "Copy the link" is not read out.
- **Resting the mouse or the focus on the button does not hold its clock,** because the hand is already there after the press. A dialog in front or a hidden tab still pauses and restarts it.
- **Without `https`,** `navigator.clipboard` can be absent or refuse, so keep the words selectable beside the button.

## A server to begin with

It knows three people, and takes a second for each answer. So one sees everything that a real one can do to a page. `server.ts`, beside the folders of the parts:

```ts
// Stands in for your server. Each answer takes a second, or as many milliseconds as `?after=300` says. With `?no` it says no the
// first time, as a server does that is down for a moment.
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly wrote: string;
}
const PEOPLE: readonly Person[] = [
  { id: "ada", name: "Ada Moss", wrote: "Wrote an hour ago" },
  { id: "ben", name: "Ben Hale", wrote: "Wrote yesterday" },
  { id: "cleo", name: "Cleo Finn", wrote: "Never wrote" },
];

let isDown: boolean | undefined;
function answer<T>(gives: T): Promise<T> {
  const asked = new URLSearchParams(location.search);
  const [isNo, after] = [isDown ?? asked.has("no"), Number(asked.get("after") ?? 1000)];
  isDown = false;
  return new Promise((then, refuse) => {
    setTimeout(() => (isNo ? refuse(new Error("The server took too long.")) : then(gives)), after);
  });
}
export const server = {
  people: (): Promise<readonly Person[]> => answer(PEOPLE),
  delete: (id: string): Promise<string> => answer(id),
};
```

## If you know another library

The names on the left are those of Material UI, MUI X, Joy UI and Base UI. What isn't in this table has no part yet.

| There                                                              | Here                                                                                                                                                |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppBar`, `Toolbar`                                                | [The head of a page](#the-head-of-a-page), and `Header` in [the frame](#the-frame-of-an-app)                                                        |
| `Drawer`                                                           | [The frame of an app](#the-frame-of-an-app)                                                                                                         |
| `Dialog`, `AlertDialog`, `Modal`, `ModalDialog`, `Backdrop`        | [A question](#a-question) and [Something new](#something-new)                                                                                       |
| `Menu`, `MenuItem`, `Dropdown`                                     | [A menu](#a-menu)                                                                                                                                   |
| `Tabs`, `TabList`, `Tab`, `TabPanel`                               | [Tabs](#tabs): buttons in one box whose arrows show different states of another                                                                     |
| `Collapse`                                                         | [Something that folds](#something-that-folds): a button whose arrow says `"unfolds"`                                                                |
| `Accordion`, `AccordionSummary`, `AccordionDetails`                | [Questions and answers](#questions-and-answers): the same in a `.many` list                                                                         |
| `Popover`, `Popper`                                                | The same as a menu, with anything in it: `column.over("Page").below("More")`                                                                        |
| `Snackbar`, `Toast`                                                | [A note](#a-note), and [Copy](#copy) for a button that says "Copied" for a moment                                                                   |
| `Alert`                                                            | The message in [The head of a page](#the-head-of-a-page)                                                                                            |
| `IconButton`, `Fab`, `Badge`                                       | [Buttons with a sign](#buttons-with-a-sign)                                                                                                         |
| `SpeedDial`                                                        | A button that floats, and [a menu](#a-menu) `.above` it                                                                                             |
| `loading` of a `Button`                                            | It says "One moment…", and `null` turns it off: [A question](#a-question)                                                                           |
| `List`, `ListItem`, `Avatar`                                       | [A list from a server](#a-list-from-a-server)                                                                                                       |
| `Table`, `DataGrid`                                                | [A table](drawing.md#tables). No hand can pull a column wider, and a cell only turns into a field when code says so                                 |
| `Switch`                                                           | `toggle`, as in [Settings](#settings)                                                                                                               |
| `Select`, `NativeSelect`                                           | `choice`: [Choosing](drawing.md#choosing). It opens the list of the device, always for exactly one, and nobody can search in that                   |
| `Slider`                                                           | `slider`: [Sliders](drawing.md#sliders). It lies, and has a single knob, so from one number to another takes two of them                            |
| `DatePicker`, `TimePicker`, `DigitalClock`                         | A field that takes [a day or a time](drawing.md#a-day-a-time-and-a-color). It opens the calendar or the clock of the device                         |
| `DateTimePicker`, `DateRangePicker`                                | Two of these fields beside each other                                                                                                               |
| `VisuallyHiddenInput` in a `Button`                                | A field that takes [files or a picture](drawing.md#files-and-pictures). One can also drop them there                                                |
| `Button`, `Link`, `Typography`                                     | `button`, `link`, and `title` or `text`: [What a box is](drawing.md#what-a-box-is)                                                                  |
| `Box`, `Stack`, `Grid`, `Container`                                | `row`, `column` and `.rest`: [How large it is](drawing.md#how-large-it-is)                                                                          |
| `Paper`, `Sheet`                                                   | A box, and [its look](looks.md#what-it-says-about-a-box)                                                                                            |
| `AspectRatio`, `CardMedia`                                         | `picture`: it always fills its box                                                                                                                  |
| `Gauge`, `SparkLineChart`, `LineChart`                             | [Charts](charts.md)                                                                                                                                 |
| `Portal`, `FocusTrap`, `ClickAwayListener`, `NoSsr`, `CssBaseline` | Nobody needs them. The page does all of that by itself                                                                                              |
| `useMediaQuery`                                                    | A page for a phone is drawn beside the one for a desk, and code shows the one that fits: [The frame of an app](#the-frame-of-an-app)                |
| `Divider`, `Separator`                                             | We don't want one. A line says nothing, so it's a matter of [the look](looks.md#what-it-says-about-a-box): an `edge`, or a `shadow` that isn't soft |
| `Menubar`, `NavigationMenu`                                        | We don't want one. Buttons in a row, each with [its menu](#a-menu), do the same                                                                     |
| `PreviewCard`                                                      | We don't want one. No finger and no key gets there, so let a press open something at the name                                                       |
| `Masonry`                                                          | We don't want one. Nobody knows in which order to read it                                                                                           |
