# Parts to take

Whatever nearly every app needs in its first week, drawn once and right: a list from a server, a question, a menu, the frame of an app. Take the lines of a part into your own drawing, and its functions into your own code. They're yours then, so change names and words as you like. On another page of your app, the same part is one line: `Question: same("Lists.Question")`. In the code, `../server` stands in for your own server: [this one](#a-server-to-begin-with) will do until you have it.

**[All of them run here](https://fitzzero.github.io/quickdraw-ui/parts/),** in the bones and in three other looks, with their code to copy. Whoever has a checkout finds them at http://localhost:3061/parts/ after `bun run dev`. With `&no` in the address, the server says no the first time, so one sees what happens then.

| You want to                                                                 | Take                                                  |
| --------------------------------------------------------------------------- | ----------------------------------------------------- |
| show what a server has, also while it's on its way and when it can't come   | [A list from a server](#a-list-from-a-server)         |
| ask before something goes for good                                          | [A question](#a-question)                             |
| let somebody make something new, or give it a name                          | [Something new](#something-new)                       |
| offer what one can do with a row                                            | [A menu](#a-menu)                                     |
| hold all pages of an app together, on a desk and on a phone                 | [The frame of an app](#the-frame-of-an-app)           |
| let somebody choose how your app behaves                                    | [Settings](#settings)                                 |
| have a button that only shows a sign, one with a number, or one that floats | [Buttons with a sign](#buttons-with-a-sign)           |
| begin a page with its name, a way back and a message                        | [The head of a page](#the-head-of-a-page)             |
| say why one doesn't see what one came for                                   | [Nothing here](#nothing-here)                         |
| switch between parts of one page                                            | [Tabs](#tabs)                                         |
| hide details in their place until somebody asks for them                    | [Something that folds](#something-that-folds)         |
| answer a list of questions, each in its own row                             | [Questions and answers](#questions-and-answers)       |
| let somebody know something happened, and undo it                           | [A note](#a-note)                                     |
| put words into the clipboard and say that it worked                         | [Copy](#copy)                                         |
| lay cards with a picture, words and a button beside each other              | [Cards](#cards)                                       |
| lead somebody through a form one step at a time                             | [Step by step](#step-by-step)                         |
| show the places above this one, and lead back to each                       | [Where one is](#where-one-is)                         |
| step through the pages of a long list, on a desk and on a phone             | [The pages of a list](#the-pages-of-a-list)           |
| append the next slice of a list from a server in place                      | [Show more](#show-more)                               |
| unfold groups, folders and files inside each other                          | [Folders](#folders)                                   |
| put three ways through an app at the lower edge of a phone                  | [The lower bar of a phone](#the-lower-bar-of-a-phone) |
| list what happened when, newest first                                       | [What happened when](#what-happened-when)             |
| show lines of code that scroll to the side, with a button to copy them      | [Lines of code](#lines-of-code)                       |
| lay photos in a grid and open one large, with buttons for the next and last | [Photos](#photos)                                     |
| filter a list by small words, and take chosen ones away                     | [Small words](#small-words)                           |
| show a few faces in a row, and how many more are there                      | [Faces in a row](#faces-in-a-row)                     |
| show a number on a dashboard, and how much it moved                         | [A number with its change](#a-number-with-its-change) |
| open a dialog where a few letters jump to any place                         | [Find anything](#find-anything)                       |
| let people write messages, while older ones come in above                   | [A chat](#a-chat)                                     |

- **Each part is a small app of its own,** in two files. Put both into a folder, and `play(element, app, { skin: withoutNames(bones) })` runs it, as [the small app](../README.md#use-it-in-an-app) in the README does. Keep `drawing.ts` to its imports and `export default drawing({ … })` without comments so a board can read and write the file.
- **What stands around a part is an example.** Below each heading, the text says which boxes are the part itself. In the code, those are the functions that end with `Of`, and all that they use. `app` at the end is the example.
- **When you put several parts below each other on one `screen.scrolls` page,** drop `.rest.scrolls` on the inner lists (`column({ … })` instead of `column.rest.scrolls({ … })`): `.rest.scrolls` fills the remaining height of a fixed screen, and inside an unsized `column` on a scrolling page it leaves no height for its rows.
- **What isn't in the code, the page does by itself:** keys, focus, what a screen reader says. That stands below each part. So don't write it again, and never a line for a key or a role.
- **`Fill<typeof Drawing, "Question">` takes the short box name** as long as only one box has it. Once a second page or part has the same name, whatever names it says the whole address: `.to("Lists.Question", "closes")` in the drawing, and `Fill<typeof Drawing, "Lists.Question">` in the code. The compiler says where.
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
- **When a link in the menu leads to another page,** the menu goes away with the old page. When a link stays on the same page, close the menu in code or take a `button` instead.
- **When a link in the menu leads to another page,** the menu goes away with the old page. When a link stays on the same page, close the menu in code or take a `button` instead.
- **When a link in the menu leads to another page,** the menu goes away with the old page. When a link stays on the same page, close the menu in code or take a `button` instead.
- **When a link in the menu leads to another page,** the menu goes away with the old page. When a link stays on the same page, close the menu in code or take a `button` instead.
- **When a link in the menu leads to another page,** the menu goes away with the old page. When a link stays on the same page, close the menu in code or take a `button` instead.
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

## Cards

Take them when each item has a picture, a link and an action of its own, and as many should stand beside each other as the window has room for. For plain rows without cards, take [A list from a server](#a-list-from-a-server). The part is `Recipes.List`.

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
  Recipes: screen.wide(1280).high(800)({
    Heading: title("Recipes"),
    List: row.wraps.rest.scrolls({
      Recipe: column.rest.many.wide(300)({
        Dish: picture.high(160),
        Name: link("Potato soup").example,
        About: text("Half an hour, four people").example,
        Keep: button("Keep").at("left"),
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

interface Recipe {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly kept: boolean;
}
interface State {
  readonly recipes: readonly Recipe[];
}

const RecipeCard = (
  { id, name, about, kept }: Recipe,
  set: Setter<State>,
): Fill<typeof Drawing, "Recipes.List.Recipe"> => {
  const says = kept ? "Kept" : "Keep";
  return {
    Dish: { src: null, letter: name },
    Name: { to: `#${id}`, says: name },
    About: about,
    Keep: {
      says,
      on: kept,
      called: `${says} ${name}`,
      onPress: () =>
        set(({ recipes }) => ({
          recipes: recipes.map((one) => (one.id === id ? { ...one, kept: !one.kept } : one)),
        })),
    },
  };
};

export const app: Screen<State> = {
  start: () => ({
    recipes: [
      { id: "soup", name: "Potato soup", about: "Half an hour, four people", kept: false },
      { id: "bread", name: "Rye bread", about: "One loaf, ten slices", kept: true },
      { id: "pie", name: "Apple pie", about: "One hour, six people", kept: false },
    ],
  }),
  show: (now, set) =>
    fill(Drawing, "Recipes", {
      Recipe: { ...each(now.recipes, RecipeCard, set), says: "Recipes" },
    }),
};
```

- **`row.wraps` lays as many cards beside each other as fit,** and `column.rest.many.wide(300)` lets each row of cards share the remaining width cleanly on a desk and stack one below the other on a phone.
- **`Dish` takes `letter: name` without `says`,** so one sees the first letter until a photo is there and a screen reader hears `Name` only once.
- **`Keep` says whose button it is** (`called: "Keep Potato soup"` or `"Kept Potato soup"`) while `on: kept` marks the ones already kept.

## Step by step

Take it when a task has three or four small steps in order, and showing all fields at once would crowd the page. When somebody switches freely between parts of one thing, take [Tabs](#tabs). The part is `Where` and `Step`.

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
  Booking: screen.wide(390).high(844)({
    Where: text("Step 2 of 4").example,
    Step: column.rest.scrolls.states({
      boat: {
        "Which boat": title("Your boat"),
        "Boat label": text("Boat name").for("Boat"),
        Boat: field,
        "To nights": button("Next").at("left"),
      },
      nights: {
        "How long": title("How many nights"),
        "Nights label": text("Nights").for("Nights"),
        Nights: field.takes("number"),
        "Nights nav": row({
          "Back to boat": button("Back"),
          "To contact": button("Next"),
        }),
      },
      contact: {
        "Who books": title("Where to write"),
        "Email label": text("Email").for("Email"),
        Email: field.takes("email"),
        "Contact nav": row({
          "Back to nights": button("Back"),
          "To check": button("Next"),
        }),
      },
      check: {
        Review: title("Check your berth"),
        Summary: text("Nordlys, 2 nights, ada@example.com").example,
        "Check nav": row({
          "Back to contact": button("Back"),
          Book: button("Book it"),
        }),
      },
      done: {
        Booked: title("Berth booked"),
        Note: text("We sent a note to ada@example.com.").example,
        Again: button("Book again").at("left"),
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

const ORDER = ["boat", "nights", "contact", "check"] as const;
type Step = (typeof ORDER)[number] | "done";
interface State {
  readonly step: Step;
  readonly boat: string;
  readonly nights: string;
  readonly email: string;
}

function stepsOf(now: State, set: Setter<State>): Fill<typeof Drawing, "Booking"> {
  const { step, boat, nights, email } = now;
  const go = (next: Step): void => set(() => ({ step: next }));
  const at = ORDER.indexOf(step as (typeof ORDER)[number]);
  const toNights = boat.trim() === "" ? null : () => go("nights");
  const toContact = Number(nights) > 0 ? () => go("contact") : null;
  const toCheck = email.includes("@") ? () => go("check") : null;
  const count = Number(nights);
  return {
    Where: at < 0 ? "Done" : `Step ${at + 1} of ${ORDER.length}`,
    Step: step,
    Boat: {
      value: boat,
      onType: (words) => set(() => ({ boat: words })),
      onEnter: () => toNights?.(),
    },
    "To nights": toNights,
    Nights: {
      value: nights,
      least: 1,
      onType: (words) => set(() => ({ nights: words })),
      onEnter: () => toContact?.(),
    },
    "Back to boat": () => go("boat"),
    "To contact": toContact,
    Email: {
      value: email,
      onType: (words) => set(() => ({ email: words })),
      onEnter: () => toCheck?.(),
    },
    "Back to nights": () => go("nights"),
    "To check": toCheck,
    Summary: `${boat.trim()}, ${nights} ${count === 1 ? "night" : "nights"}, ${email.trim()}`,
    "Back to contact": () => go("contact"),
    Book: () => go("done"),
    Note: `We sent a note to ${email.trim()}.`,
    Again: () => set(() => ({ step: "boat", boat: "", nights: "1", email: "" })),
  };
}

export const app: Screen<State> = {
  start: () => ({ step: "boat", boat: "Nordlys", nights: "2", email: "ada@example.com" }),
  show: (now, set) => fill(Drawing, "Booking", stepsOf(now, set)),
};
```

- **Each step carries its own title, fields and `"Back"` / `"Next"` buttons inside `Step.states({ ... })`.** When one step gives way to the next, the page moves the keyboard focus straight into the new step's field or button instead of leaving it stuck on a shared button at the bottom.
- **Give each step's buttons their own box names** (`"To nights"`, `"Back to boat"`, `"To contact"`) while keeping their visible words `"Back"` and `"Next"`. That keeps `Fill<typeof Drawing, "Booking">` flat, and avoids putting `.to(...)` state arrows on sibling buttons (which turns a row into [Tabs](#tabs)).
- **`State` keeps `boat`, `nights` and `email` across steps,** so pressing `"Back"` leaves everything typed in place, and `Enter` in a field advances as soon as its value is valid.
- **With [`pages`](pages.md),** put the step in the address (`Page<Shared, "/book?step">`) and advance with `step(() => ({ step: "nights" }))` so Back in the browser steps back through the form and announces each step's title.

## Where one is

Take it when places sit three or more levels deep and somebody needs a direct way back to any level above. When there is only one page above this one, `Back` in [The head of a page](#the-head-of-a-page) is enough. The part is `Deck.Nav`.

`drawing.ts`:

```ts
import { column, drawing, link, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Deck: screen.wide(390).high(844)({
    Nav: row.wraps({
      Way: row.many({
        Crumb: link("Harbour").example,
        Sign: text("›").at("left middle"),
      }),
      Here: text("Nordlys").example.at("left middle"),
    }),
    Heading: title("Nordlys").example,
    About: text("Wooden sloop at berth 4.").example,
    Inside: column.onlyIn("more")({
      Place: link("Cabin").example.many,
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Place {
  readonly id: string;
  readonly name: string;
  readonly parent: string | null;
  readonly about: string;
}
const PLACES: readonly Place[] = [
  { id: "harbour", name: "Harbour", parent: null, about: "Two piers and ten boats." },
  { id: "north", name: "North pier", parent: "harbour", about: "Six berths by the sea wall." },
  { id: "south", name: "South pier", parent: "harbour", about: "Four berths by the fuel dock." },
  { id: "nordlys", name: "Nordlys", parent: "north", about: "Wooden sloop at berth 4." },
  { id: "cabin", name: "Cabin", parent: "nordlys", about: "Four bunks and a map table." },
  { id: "sails", name: "Sails", parent: "nordlys", about: "Two white sails, folded dry." },
];

interface Crumb {
  readonly place: Place;
  readonly ways: readonly Place[];
  readonly inside: readonly Place[];
}
function waysTo(place: Place): readonly Place[] {
  const above = PLACES.find(({ id }) => id === place.parent);
  return above ? [...waysTo(above), above] : [];
}
const CRUMBS: readonly Crumb[] = PLACES.map((place) => ({
  place,
  ways: waysTo(place),
  inside: PLACES.filter(({ parent }) => parent === place.id),
}));
const START = CRUMBS.find(({ place }) => place.id === "nordlys") as Crumb;

interface State {
  readonly at: Crumb;
}

const WayRow = ({ id, name }: Place): Fill<typeof Drawing, "Deck.Nav.Way"> => ({
  Crumb: { to: `#${id}`, says: name },
});
const PlaceRow = ({ id, name }: Place): Fill<typeof Drawing, "Deck.Inside.Place"> => ({
  to: `#${id}`,
  says: name,
});
const whereOf = ({ at: { place, ways, inside } }: State): Fill<typeof Drawing, "Deck"> => ({
  is: inside.length > 0 ? "more" : null,
  Way: { ...each(ways, WayRow), says: "Where you are" },
  Here: place.name,
  Heading: place.name,
  About: place.about,
  Place: { ...each(inside, PlaceRow), says: "Inside" },
});

export const app: Screen<State> = {
  start: () => ({ at: START }),
  follow: (set) => {
    const tell = (): void => {
      const at = CRUMBS.find(({ place }) => location.hash === `#${place.id}`) ?? START;
      set(() => ({ at }));
    };
    tell();
    addEventListener("hashchange", tell);
    return () => removeEventListener("hashchange", tell);
  },
  show: (now) => fill(Drawing, "Deck", whereOf(now)),
};
```

- **`Nav` is a `<nav>` landmark** because of its name and the links inside it, and `row.wraps` lets a deep trail wrap cleanly on a phone.
- **Each `Way` row pairs a leaf `Crumb: link("Harbour")` with `Sign: text("›")`,** so every link stays finger-sized across looks while a screen reader hears `"Harbour"` without the sign.
- **`Here` is plain `text` rather than a link to the current page,** so Tab goes straight on to what is inside the place.

## The pages of a list

Take it when a list has many pages and somebody wants to jump to the end, share a page number in the address, or step back with the browser. When people only read on from the top, take [Show more](#show-more). The part is `Boats.Nav` on a desk and `Boats phone.Nav` on a phone.

`drawing.ts`:

```ts
import { column, drawing, link, row, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Boats: screen.wide(1280).high(800)({
    Heading: title("Boats"),
    List: column.rest.scrolls({
      Boat: row.many({
        Name: text("Boat 1").example.rest,
        Berth: text("Pier 1").example,
      }),
    }),
    Nav: row.at("middle")({
      Before: link("‹").disabled.wide(56),
      Step: row.many({
        Gap: text("…").onlyIn("gap"),
        Page: link("1").example.wide(72),
      }),
      After: link("›").disabled.wide(56),
    }),
  }),

  "Boats phone": screen.wide(390).high(844)({
    Heading: title("Boats"),
    List: same("Boats.List"),
    Nav: row({
      Before: link("‹").disabled.wide(56),
      Where: text("4 of 20").example.rest,
      After: link("›").disabled.wide(56),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Boat {
  readonly id: number;
  readonly name: string;
  readonly berth: string;
}
interface Step {
  readonly id: number;
  readonly isGap: boolean;
}
interface State {
  readonly at: number;
  readonly isPhone: boolean;
}

const [PER_PAGE, PAGES] = [3, 20];
const BOATS: readonly Boat[] = Array.from({ length: PER_PAGE * PAGES }, (_, k) => ({
  id: k + 1,
  name: `Boat ${k + 1}`,
  berth: `Pier ${Math.floor(k / 10) + 1}`,
}));

function pagesAround(at: number, count: number): readonly number[] {
  const near = [1, at - 1, at, at + 1, count].filter((n) => n >= 1 && n <= count);
  return [...new Set(near)].sort((a, b) => a - b);
}

const BoatRow = ({ name, berth }: Boat): Fill<typeof Drawing, "Boats.List.Boat"> => ({
  Name: name,
  Berth: berth,
});
const StepRow = ({ id, isGap }: Step, at: number): Fill<typeof Drawing, "Boats.Nav.Step"> => ({
  is: isGap ? "gap" : null,
  Page: { to: `#page-${id}`, says: `${id}`, on: id === at },
});
const sliceAt = (at: number): readonly Boat[] => BOATS.slice((at - 1) * PER_PAGE, at * PER_PAGE);
const endsOf = (at: number) => ({
  Before: { to: at > 1 ? `#page-${at - 1}` : "", called: "Previous page" },
  After: { to: at < PAGES ? `#page-${at + 1}` : "", called: "Next page" },
});
function deskOf(at: number): Fill<typeof Drawing, "Boats"> {
  const numbers = pagesAround(at, PAGES);
  const steps = numbers.map((n, k) => ({ id: n, isGap: n > (numbers[k - 1] ?? 0) + 1 }));
  return {
    Boat: { ...each(sliceAt(at), BoatRow), says: "Boats" },
    ...endsOf(at),
    Step: { ...each(steps, StepRow, at), says: "Pages" },
  };
}
const phoneOf = (at: number): Fill<typeof Drawing, "Boats phone"> => ({
  List: { Boat: { ...each(sliceAt(at), BoatRow), says: "Boats" } },
  ...endsOf(at),
  Where: `${at} of ${PAGES}`,
});

export const app: Screen<State> = {
  start: () => ({ at: 1, isPhone: false }),
  follow: (set) => {
    const narrow = matchMedia("(max-width: 700px)");
    const tell = (): void => {
      const asked = Number(/^#page-(\d+)$/.exec(location.hash)?.[1]);
      const at = asked >= 1 && asked <= PAGES ? asked : 1;
      set(() => ({ at, isPhone: narrow.matches }));
    };
    tell();
    addEventListener("hashchange", tell);
    narrow.addEventListener("change", tell);
    return () => {
      removeEventListener("hashchange", tell);
      narrow.removeEventListener("change", tell);
    };
  },
  show: ({ at, isPhone }) =>
    isPhone ? fill(Drawing, "Boats phone", phoneOf(at)) : fill(Drawing, "Boats", deskOf(at)),
};
```

- **`pagesAround` keeps the first page, the last page, and the neighbours of `at`** (`1 … 3 4 5 … 20` on page 4), and `is: "gap"` shows `Gap: text("…")` wherever numbers were skipped (`aria-hidden` automatically beside the link).
- **`.wide(56)` and `.wide(72)` keep every link easy to hit with a finger** and wide enough for two-digit numbers even when letters are twice as large.
- **A phone gets its own `"Boats phone"` screen** sharing `same("Boats.List")` and showing `Where: text("4 of 20").example.rest` between `Before` and `After`, and `show` picks between the two screens on `isPhone`. When pagination sits inside a single screen that already fits both widths, give `Nav` two `.states({ desk: { … }, phone: { … } })` and pass `Nav: isPhone ? "phone" : "desk"` instead.
- **`on: id === at` marks the current page** (`aria-current="page"`), and `.disabled` on `Before` and `After` turns them into disabled links (`aria-disabled="true"`) whenever `to` is `""` at the ends. When your page also has another box named `Step`, give one of them another name or fill `"Nav.Step"` by its path.

## Show more

Take it for a log or feed where somebody reads from the start and asks for another slice when they reach the end. When the whole list comes at once, take [A list from a server](#a-list-from-a-server). The part is `Log.List`.

`drawing.ts`:

```ts
import { button, column, drawing, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Log: screen.wide(390).high(844)({
    Heading: title("Harbour log"),
    List: column.rest.scrolls({
      Entry: text("08:15 · North gate opened").example.many,
      Wrong: text("More couldn't come. Try again.").onlyIn("wrong"),
      More: button("Show more").onlyIn("more"),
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

const BATCH = 2;
interface State {
  readonly entries: readonly string[];
  readonly hasMore: boolean;
  readonly isAsking: boolean;
  readonly isWrong: boolean;
}

const EntryRow = (entry: string): string => entry;

function moreOf(now: State, set: Setter<State>): Fill<typeof Drawing, "Log"> {
  const { entries, hasMore, isAsking, isWrong } = now;
  const load = async (): Promise<void> => {
    set(() => ({ isAsking: true, isWrong: false }));
    try {
      const next = await server.more(entries.length);
      set((before) => ({
        entries: [...before.entries, ...next],
        hasMore: next.length === BATCH,
        isAsking: false,
      }));
    } catch {
      set(() => ({ isAsking: false, isWrong: true }));
    }
  };
  return {
    List: [...(hasMore ? ["more" as const] : []), ...(isWrong ? ["wrong" as const] : [])],
    Entry: { ...each(entries, EntryRow), says: "Harbour log" },
    More: isAsking ? { says: "One moment…", onPress: null } : load,
  };
}

export const app: Screen<State> = {
  start: () => ({
    entries: ["08:15 · North gate opened", "09:40 · Nordlys tied up"],
    hasMore: true,
    isAsking: false,
    isWrong: false,
  }),
  show: (now, set) => fill(Drawing, "Log", moreOf(now, set)),
};
```

- **Existing entries keep their IDs when `[...before.entries, ...next]` appends new ones,** so the scroll position stays right where the reader was.
- **While the server answers,** `More` says `"One moment…"` with `onPress: null`, and once fewer than `BATCH` entries come back, `"more"` leaves `List` so the button disappears.
- **When the slice fails,** `Wrong` appears right above `"Show more"` so the reader can press again without losing the entries already on screen.

## Folders

Take it for things nested inside things—groups, folders, topics and files—where somebody unfolds only the branch they want. For a flat list of disclosures, take [Questions and answers](#questions-and-answers). The part is `Files.Tree`.

`drawing.ts`:

```ts
import { button, column, drawing, link, screen, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Files: screen.wide(390).high(844)({
    Heading: title("Files"),
    Tree: column.rest.scrolls({
      Group: column.many({
        "Open group": button("Harbour").example.at("left").to("Folder", "unfolds"),
        Folder: column.many.onlyIn("open")({
          "Open folder": button("North pier").example.at("left").to("Topic", "unfolds"),
          Topic: column.many.onlyIn("open")({
            "Open topic": button("Nordlys").example.at("left").to("File", "unfolds"),
            File: link("Deck plan").example.many.onlyIn("open"),
          }),
        }),
      }),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface FileItem {
  readonly id: string;
  readonly name: string;
}
interface Topic {
  readonly id: string;
  readonly name: string;
  readonly files: readonly FileItem[];
}
interface Folder {
  readonly id: string;
  readonly name: string;
  readonly topics: readonly Topic[];
}
interface Group {
  readonly id: string;
  readonly name: string;
  readonly folders: readonly Folder[];
}
interface Shared {
  readonly open: ReadonlySet<string>;
  readonly toggle: (id: string) => void;
}
interface State {
  readonly open: ReadonlySet<string>;
}

const GROUPS: readonly Group[] = [
  {
    id: "harbour",
    name: "Harbour",
    folders: [
      {
        id: "north",
        name: "North pier",
        topics: [
          {
            id: "nordlys",
            name: "Nordlys",
            files: [
              { id: "deck", name: "Deck plan" },
              { id: "log", name: "Crew log" },
            ],
          },
          { id: "tern", name: "Tern", files: [{ id: "rig", name: "Sail plan" }] },
        ],
      },
      {
        id: "south",
        name: "South pier",
        topics: [{ id: "gull", name: "Gull", files: [{ id: "berth", name: "Berth note" }] }],
      },
    ],
  },
  {
    id: "yard",
    name: "Boat yard",
    folders: [
      {
        id: "shed",
        name: "Dry shed",
        topics: [{ id: "spars", name: "Spars", files: [{ id: "mast", name: "Mast list" }] }],
      },
    ],
  },
];

const FileRow = ({ id, name }: FileItem): Fill<typeof Drawing, "File"> => ({
  to: `#${id}`,
  says: name,
});
const TopicRow = ({ id, name, files }: Topic, shared: Shared): Fill<typeof Drawing, "Topic"> => ({
  is: shared.open.has(id) ? "open" : null,
  "Open topic": { says: name, onPress: () => shared.toggle(id) },
  File: { ...each(files, FileRow, shared), says: name },
});
const FolderRow = (
  { id, name, topics }: Folder,
  shared: Shared,
): Fill<typeof Drawing, "Folder"> => ({
  is: shared.open.has(id) ? "open" : null,
  "Open folder": { says: name, onPress: () => shared.toggle(id) },
  Topic: { ...each(topics, TopicRow, shared), says: name },
});
const GroupRow = ({ id, name, folders }: Group, shared: Shared): Fill<typeof Drawing, "Group"> => ({
  is: shared.open.has(id) ? "open" : null,
  "Open group": { says: name, onPress: () => shared.toggle(id) },
  Folder: { ...each(folders, FolderRow, shared), says: name },
});

export const app: Screen<State> = {
  start: () => ({ open: new Set() }),
  show: ({ open }, set) => {
    const toggle = (id: string): void =>
      set((now) => {
        const next = new Set(now.open);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        return { open: next };
      });
    return fill(Drawing, "Files", {
      Group: { ...each(GROUPS, GroupRow, { open, toggle }), says: "Files" },
    });
  },
};
```

- **Each level is a `.many` box whose button points `.to("<Child>", "unfolds")` at the `.many.onlyIn("open")` list inside it,** with no extra wrapper columns in between. Every button gets `aria-expanded` and `aria-controls` for its own branch automatically.
- **One `{ open, toggle }` object goes as the third argument to `each()` at all three levels,** so no row function closes over changing state from outside.
- **Folding an outer group hides its whole subtree** while keeping `open` in `State`, so unfolding `"Harbour"` again restores whichever inner folders were open.

## The lower bar of a phone

Take it when a phone app has three or four top-level places that somebody switches between with a thumb. For more places, or for a page that runs on a desk as well, take [The frame of an app](#the-frame-of-an-app). The part is `Harbour.Nav`.

`drawing.ts`:

```ts
import { column, drawing, link, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Harbour: screen.wide(390).high(844)({
    Main: column.rest.scrolls({
      Heading: title("Pier").example,
      Words: text("Ten boats are tied up tonight.").example,
    }),
    Nav: row({
      Pier: link("Pier").rest,
      Log: link("Log").rest,
      Map: link("Map").rest,
    }),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill, type Link } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const PLACES = ["Pier", "Log", "Map"] as const;
type Place = (typeof PLACES)[number];
const WORDS: Readonly<Record<Place, string>> = {
  Pier: "Ten boats are tied up tonight.",
  Log: "North gate opened at eight.",
  Map: "Two free berths by the sea wall.",
};
interface State {
  readonly at: Place;
}

const linkTo = (place: Place, at: Place): Link => ({ to: `#${place}`, on: place === at });
const barOf = ({ at }: State): Fill<typeof Drawing, "Harbour"> => ({
  Heading: at,
  Words: WORDS[at],
  Pier: linkTo("Pier", at),
  Log: linkTo("Log", at),
  Map: linkTo("Map", at),
});

export const app: Screen<State> = {
  start: () => ({ at: "Pier" }),
  follow: (set) => {
    const tell = (): void => {
      const at = PLACES.find((place) => location.hash === `#${place}`) ?? "Pier";
      set(() => ({ at }));
    };
    tell();
    addEventListener("hashchange", tell);
    return () => removeEventListener("hashchange", tell);
  },
  show: (now) => fill(Drawing, "Harbour", barOf(now)),
};
```

- **`Main` takes `.rest.scrolls` above `Nav`,** so `Nav` stays pinned at the lower edge of the screen while the content above it scrolls.
- **Keep the link words short (three or four letters each)** so `.rest` gives each link room for a thumb and fits side by side on a `390`-wide phone even with letters twice as large.
- **`Nav` becomes a `<nav>` landmark** and `on: place === at` marks the current place with `aria-current="page"`.

## What happened when

Take it for a history of events in time order, with when each happened beside what it was. The part is `History.Log`.

`drawing.ts`:

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  History: screen.wide(390).high(844)({
    Head: row({
      Heading: title("North pier").rest,
      Add: button("Gate closed"),
    }),
    Log: column.rest.scrolls({
      Event: row.many({
        When: text("14:20").example.at("top"),
        What: column.rest({
          Title: title("Nordlys tied up").example,
          About: text("Berth 4, two nights.").example,
        }),
      }),
    }),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Event {
  readonly id: number;
  readonly when: string;
  readonly title: string;
  readonly about: string;
}
interface State {
  readonly events: readonly Event[];
  readonly isClosed: boolean;
}

const CLOSING: Event = {
  id: 3,
  when: "18:00",
  title: "Gate closed",
  about: "Night watch on duty.",
};

const EventRow = ({ when, title, about }: Event): Fill<typeof Drawing, "History.Log.Event"> => ({
  When: when,
  Title: title,
  About: about,
});

export const app: Screen<State> = {
  start: () => ({
    events: [
      { id: 2, when: "14:20", title: "Nordlys tied up", about: "Berth 4, two nights." },
      { id: 1, when: "08:15", title: "North gate opened", about: "Day watch on duty." },
    ],
    isClosed: false,
  }),
  show: ({ events, isClosed }, set) =>
    fill(Drawing, "History", {
      Add: isClosed
        ? null
        : () => set((now) => ({ events: [CLOSING, ...now.events], isClosed: true })),
      Event: { ...each(events, EventRow), says: "What happened" },
    }),
};
```

- **`When` sits `.at("top")` with its natural width** rather than a fixed pixel width, so `"14:20"` never clips when letters are twice as large, and `What` takes `.rest` beside it.
- **Each `Event` has a `title` inside `What`,** so screen reader heading navigation steps cleanly from event to event while the list itself is called `"What happened"`.

## Lines of code

Take it for a command or snippet that must keep its spacing on one line per command, scroll to the side on a narrow screen, and copy cleanly. For a single link or token, take [Copy](#copy). The part is `Guide.Sample`.

`drawing.ts`:

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Guide: screen.wide(390).high(844)({
    Heading: title("Start it"),
    Intro: text("Install the package and start the page."),
    Sample: column({
      Bar: row({
        File: text("Terminal").example.rest,
        Copy: button("Copy").at("right middle"),
      }),
      Lines: row.scrolls({
        Line: text("npm install @fitzzero/quickdraw-ui esbuild").example,
      }),
    }),
    Next: text("It opens the page in your browser."),
  }),
});
```

`app.ts`:

```ts
import { code, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const SNIPPET = [
  "npm install --save-dev @fitzzero/quickdraw-ui esbuild typescript",
  "npx --no-install quickdraw-ui dev --open",
].join("\n");

interface State {
  readonly isCopied: boolean;
}

function sampleOf(
  { isCopied }: State,
  set: Setter<State>,
): Pick<Fill<typeof Drawing, "Guide">, "File" | "Copy" | "Line"> {
  return {
    File: "Terminal",
    Copy: {
      says: isCopied ? "Copied" : "Copy",
      onPress: () => {
        void navigator.clipboard?.writeText(SNIPPET).then(
          () => set(() => ({ isCopied: true })),
          () => undefined,
        );
      },
      ...(isCopied && { onRead: () => set(() => ({ isCopied: false })) }),
    },
    Line: code(SNIPPET),
  };
}

export const app: Screen<State> = {
  start: () => ({ isCopied: false }),
  show: (now, set) => fill(Drawing, "Guide", sampleOf(now, set)),
};
```

- **`Lines: row.scrolls` lets long commands scroll horizontally inside `Sample`** while the page around it stays as wide as a phone screen, and `code(SNIPPET)` sets the snippet in a monospace font with preserved spacing.
- **`Copy` uses `onRead` just like [Copy](#copy),** announcing `"Copied"` once and returning to `"Copy"` after reading time without a timer in your code.

## Photos

Take it for an album of thumbnails where pressing one opens it larger in a dialog with buttons for the previous and next photo. The part is `Album.Grid` and `Album.Viewer`.

`drawing.ts`:

```ts
import {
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
  Album: screen.wide(1280).high(800)({
    Heading: title("Harbour photos"),
    Grid: row.wraps.rest.scrolls({
      Photo: column.rest.many.wide(220).to("Viewer", "opens")({
        Shot: picture.high(140),
        Caption: text("North pier").example,
      }),
    }),
    Viewer: column.wide(300).over("Album").at("middle")({
      Large: picture.wide(240).high(180).at("middle"),
      About: title("North pier").example,
      Turn: row({
        Before: button("‹").onlyIn("before"),
        Where: text("1 of 4").example.rest,
        After: button("›").onlyIn("after"),
        Close: button("Close").to("Viewer", "closes"),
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

interface Photo {
  readonly id: number;
  readonly caption: string;
  readonly isLast: boolean;
}
interface State {
  readonly photos: readonly Photo[];
  readonly open: number | null;
}

function showPhoto(set: Setter<State>, id: number): void {
  set(({ photos }) => {
    const was = photos.find(({ isLast }) => isLast)?.id ?? null;
    return {
      open: id,
      ...(was === id ? {} : { photos: photos.map((one) => ({ ...one, isLast: one.id === id })) }),
    };
  });
}

const PhotoRow = ({ id, caption, isLast }: Photo, set: Setter<State>) => ({
  Shot: { src: null, letter: caption },
  Caption: caption,
  on: isLast,
  onPress: () => showPhoto(set, id),
});

function viewerOf(
  { photos, open }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Album.Viewer"> | null {
  const at = photos.findIndex(({ id }) => id === open);
  const photo = photos[at];
  if (!photo) {
    return null;
  }
  const before = photos[at - 1];
  const after = photos[at + 1];
  const close = (): void => set(() => ({ open: null }));
  return {
    Turn: [...(before ? ["before" as const] : []), ...(after ? ["after" as const] : [])],
    Large: { src: null, says: photo.caption },
    About: photo.caption,
    Before: { onPress: before ? () => showPhoto(set, before.id) : null, called: "Previous photo" },
    Where: `${at + 1} of ${photos.length}`,
    After: { onPress: after ? () => showPhoto(set, after.id) : null, called: "Next photo" },
    Close: close,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({
    photos: [
      { id: 1, caption: "North pier", isLast: false },
      { id: 2, caption: "Fuel dock", isLast: false },
      { id: 3, caption: "Sea wall", isLast: false },
      { id: 4, caption: "Dry shed", isLast: false },
    ],
    open: null,
  }),
  show: (now, set) =>
    fill(Drawing, "Album", {
      Photo: { ...each(now.photos, PhotoRow, set), says: "Harbour photos" },
      Viewer: viewerOf(now, set),
    }),
};
```

- **`Large` is `240 x 180`**—within the `256`-pixel cap above which `picture` shows a placeholder letter instead of downloading a large image into memory.
- **`Turn` includes `"before"` only after the first photo and `"after"` only before the last,** so the first photo has no `‹` and the last has no `›`.
- **`on: isLast` marks the photo seen last in the grid (`aria-current="true"`).** Closing the dialog returns the keyboard focus to the photo that opened it today.

## Small words

Take it for filter buttons, removable chips that show what is active, and small read-only tags on each item in a list. When somebody picks chips inside a form field, take `choice.takes("search").several` in [Forms](forms.md#every-input). The part is `Boats.Filters`, `Boats.Chosen` and `Boats.List`.

`drawing.ts`:

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Boats: screen.wide(390).high(844)({
    Heading: title("Boats"),
    Filters: row.wraps({
      All: button("All"),
      Kind: button("Sails").example.many,
    }),
    Chosen: row.wraps.onlyIn("chosen")({
      Picked: button("Boats ✕").example.many,
    }),
    List: column.rest.scrolls({
      Boat: column.many({
        Name: title("Nordlys").example,
        Tags: row.wraps({
          Tag: text("Sails").example.many,
        }),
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

const KINDS = ["Boats", "Sails", "Wood"] as const;
type Kind = (typeof KINDS)[number];
interface Boat {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly Kind[];
}
const BOATS: readonly Boat[] = [
  { id: "nordlys", name: "Nordlys", tags: ["Boats", "Sails", "Wood"] },
  { id: "tern", name: "Tern", tags: ["Boats", "Sails"] },
  { id: "dory", name: "Dory", tags: ["Wood"] },
];

interface Shared {
  readonly chosen: readonly Kind[];
  readonly toggle: (kind: Kind) => void;
}
interface State {
  readonly chosen: readonly Kind[];
}

const TagItem = (tag: Kind): string => tag;
const BoatRow = ({ name, tags }: Boat): Fill<typeof Drawing, "Boats.List.Boat"> => ({
  Name: name,
  Tag: { ...each(tags, TagItem), says: "Tags" },
});
const KindRow = (
  kind: Kind,
  { chosen, toggle }: Shared,
): Fill<typeof Drawing, "Boats.Filters.Kind"> => ({
  says: kind,
  on: chosen.includes(kind),
  onPress: () => toggle(kind),
});
const PickedRow = (
  kind: Kind,
  set: Setter<State>,
): Fill<typeof Drawing, "Boats.Chosen.Picked"> => ({
  says: `${kind} ✕`,
  called: `Take away ${kind} ✕`,
  onPress: () => set(({ chosen }) => ({ chosen: chosen.filter((one) => one !== kind) })),
});

function wordsOf({ chosen }: State, set: Setter<State>): Fill<typeof Drawing, "Boats"> {
  const toggle = (kind: Kind): void =>
    set((now) => ({
      chosen: now.chosen.includes(kind)
        ? now.chosen.filter((one) => one !== kind)
        : [...now.chosen, kind],
    }));
  const shown = BOATS.filter(({ tags }) => chosen.every((kind) => tags.includes(kind)));
  return {
    is: chosen.length > 0 ? "chosen" : null,
    All: { on: chosen.length === 0, onPress: () => set(() => ({ chosen: [] })) },
    Kind: { ...each(KINDS, KindRow, { chosen, toggle }), says: "Kinds" },
    Picked: { ...each(chosen, PickedRow, set), says: "Chosen" },
    Boat: { ...each(shown, BoatRow), says: "Boats" },
  };
}

export const app: Screen<State> = {
  start: () => ({ chosen: ["Boats"] }),
  show: (now, set) => fill(Drawing, "Boats", wordsOf(now, set)),
};
```

- **`Filters`, `Chosen` and `Tags` all use `row.wraps`,** so chips wrap onto the next line instead of overflowing a phone screen.
- **Each active filter in `Filters` sets `on: true` (`aria-pressed="true"`),** and `Chosen` is `onlyIn("chosen")` so the row disappears as soon as `"All"` or the last `✕` chip clears the filter.
- **Each removable chip shows `"Boats ✕"` and passes `called: "Take away Boats ✕"`,** keeping everything on screen inside the spoken name so `watch`, screen readers and voice control agree.

## Faces in a row

Take it to show who is in a group or on duty in one compact line, with a count when more people are there than fit. For a full roster with names and actions, take [A list from a server](#a-list-from-a-server). The part is `Crew.Who`.

`drawing.ts`:

```ts
import { button, drawing, picture, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Crew: screen.wide(390).high(844)({
    Heading: title("Watch tonight"),
    Who: row({
      Face: picture.many.wide(36).high(36),
      More: text("and 3 more").example.at("left middle").onlyIn("more"),
    }),
    Join: button("Join watch").at("left"),
  }),
});
```

`app.ts`:

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const SHOWN = 4;
const ME = "Mia Bell";
interface State {
  readonly people: readonly string[];
}

const FaceItem = (name: string): Fill<typeof Drawing, "Crew.Who.Face"> => ({
  src: null,
  says: name,
});

function facesOf({ people }: State, set: Setter<State>): Fill<typeof Drawing, "Crew"> {
  const rest = people.length - SHOWN;
  const isJoined = people.includes(ME);
  return {
    Who: rest > 0 ? "more" : null,
    Face: { ...each(people.slice(0, SHOWN), FaceItem), says: "People" },
    More: rest > 0 ? `and ${rest} more` : "",
    Join: {
      says: isJoined ? "Leave watch" : "Join watch",
      on: isJoined,
      onPress: () =>
        set((now) => ({
          people: now.people.includes(ME)
            ? now.people.filter((one) => one !== ME)
            : [ME, ...now.people],
        })),
    },
  };
}

export const app: Screen<State> = {
  start: () => ({
    people: ["Ada Moss", "Ben Hale", "Cleo Finn", "Dan Reed", "Ella Ward", "Finn Cole"],
  }),
  show: (now, set) => fill(Drawing, "Crew", facesOf(now, set)),
};
```

- **Each `Face` passes `{ src: null, says: name }` (add `src: person.photo` when there is one),** so the screen shows each person's initial and a screen reader hears their full name rather than four single letters.
- **`More` is `onlyIn("more")`** and appears only when more than `SHOWN` people are present.

## A number with its change

Take it for key numbers at the top of a dashboard, each with how much it moved against yesterday or last week. When the shape over the whole day matters, take [a chart](charts.md) with `isSmall: true`. The part is `Today.Tiles`.

`drawing.ts`:

```ts
import {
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
  Today: screen.wide(390).high(844)({
    Head: row({
      Heading: title("Today").rest,
      Compare: button("A week ago"),
    }),
    Tiles: column.many({
      Label: text("Boats in port").example,
      Amount: title("42").example,
      Delta: row({
        Dot: picture.wide(12).high(12).at("left middle"),
        Words: text("6 more than yesterday").example,
      }),
    }),
  }),
});
```

`app.ts`:

```ts
import { sign, type ChartWhole } from "@fitzzero/quickdraw-ui/chart";
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

type Period = "yesterday" | "week";
interface Metric {
  readonly id: string;
  readonly label: string;
  readonly now: number;
  readonly yesterday: number;
  readonly week: number;
}
const METRICS: readonly Metric[] = [
  { id: "boats", label: "Boats in port", now: 42, yesterday: 36, week: 45 },
  { id: "free", label: "Free berths", now: 8, yesterday: 8, week: 5 },
  { id: "arrivals", label: "New today", now: 7, yesterday: 10, week: 7 },
];
const WHOLE: ChartWhole = {
  most: 1,
  depth: "days",
  parts: [
    { id: "more", value: 1 },
    { id: "same", value: 1 },
    { id: "less", value: 1 },
  ],
};
interface State {
  readonly against: Period;
}

function changeWords(diff: number, against: Period): string {
  const when = against === "week" ? "a week ago" : "yesterday";
  if (diff === 0) {
    return `Same as ${when}`;
  }
  return `${Math.abs(diff)} ${diff > 0 ? "more" : "less"} than ${when}`;
}
const TileRow = (metric: Metric, against: Period): Fill<typeof Drawing, "Today.Tiles"> => {
  const diff = metric.now - metric[against];
  const only = diff > 0 ? "more" : diff < 0 ? "less" : "same";
  return {
    Label: metric.label,
    Amount: `${metric.now}`,
    Dot: sign({ ...WHOLE, only }),
    Words: changeWords(diff, against),
  };
};

export const app: Screen<State> = {
  start: () => ({ against: "yesterday" }),
  show: ({ against }, set) => {
    const isWeek = against === "week";
    return fill(Drawing, "Today", {
      Compare: {
        on: isWeek,
        onPress: () => set(() => ({ against: isWeek ? "yesterday" : "week" })),
      },
      Tiles: { ...each(METRICS, TileRow, against), says: "Today" },
    });
  },
};
```

- **`sign({ ...WHOLE, only })` from `@fitzzero/quickdraw-ui/chart` draws the colored dot from the look's own chart palette** and carries `says: ""`, so screen readers skip the dot and read `Words` (`"6 more than yesterday"`, `"Same as yesterday"`) once.
- **`Compare` toggles `on: isWeek` (`aria-pressed`)** so everybody sees and hears which comparison period is active.

## Find anything

Take it when an app has many places or records and a button should open a search box that jumps straight to one with a few letters. The part is `Harbour.Jump`.

`drawing.ts`:

```ts
import {
  button,
  choice,
  column,
  drawing,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Harbour: screen.wide(390).high(844)({
    Bar: row({
      Heading: title("Harbour").rest,
      Open: button("Find").to("Jump", "opens"),
    }),
    Main: column.rest({
      Place: title("North pier").example,
      About: text("Ten boats, two free berths.").example,
    }),
    Jump: column.wide(320).over("Harbour").at("middle")({
      Ask: title("Go to"),
      Where: choice("Type a place").takes("search"),
      Cancel: button("Cancel").at("right").to("Jump", "closes"),
    }),
  }),
});
```

`app.ts`:

```ts
import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const PLACES = [
  { id: "north", says: "North pier", about: "Ten boats, two free berths." },
  { id: "south", says: "South pier", about: "Six boats by the fuel dock." },
  { id: "fuel", says: "Fuel dock", about: "Open until six this evening." },
  { id: "office", says: "Harbour office", about: "Charts, maps and tide tables." },
  { id: "lamp", says: "Sea wall lamp", about: "Lit from dusk until dawn." },
] as const;
type PlaceId = (typeof PLACES)[number]["id"];

interface State {
  readonly at: PlaceId;
  readonly isOpen: boolean;
}

function jumpOf(
  { isOpen }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Harbour.Jump"> | null {
  if (!isOpen) {
    return null;
  }
  const close = (): void => set(() => ({ isOpen: false }));
  return {
    Where: {
      value: null,
      options: PLACES,
      onChoose: (id: PlaceId) => set(() => ({ at: id, isOpen: false })),
    },
    Cancel: close,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({ at: "north", isOpen: false }),
  show: (now, set) => {
    const place = PLACES.find(({ id }) => id === now.at) ?? PLACES[0];
    return fill(Drawing, "Harbour", {
      Open: () => set(() => ({ isOpen: true })),
      Place: place.says,
      About: place.about,
      Jump: jumpOf(now, set),
    });
  },
};
```

- **Opening `Jump` puts the keyboard focus straight into `Where: choice("Type a place").takes("search")`:** typing filters `PLACES`, `ArrowDown` / `ArrowUp` walk the matches, and `Enter` picks the highlighted match and closes `Jump`.
- **`Escape` closes the open match list on the first press and the `Jump` dialog on the second,** returning focus to `"Find"` without a single key handler in your code.
- **When a server filters thousands of items,** pass `onSearch: (text, signal) => ...` and `options: undefined` while the first answer is on its way ([Forms](forms.md#states-of-an-input)).

## A chat

A whole chat page—messages that open at the newest one, older messages loading above without jumping what somebody reads, a draft field that grows up to five lines, messages sent at once while the server confirms them, and **bold**, links and `code` in what people write—runs at [https://fitzzero.github.io/quickdraw-ui/talk/](https://fitzzero.github.io/quickdraw-ui/talk/) (and at http://localhost:3061/talk/ with `bun run dev`).

Take its drawing and screen from [`demo/talk/drawing.ts`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/talk/drawing.ts) and [`demo/talk/screen.ts`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/talk/screen.ts):

- **`Messages: column.rest.scrollsFromTheEnd`** begins at the bottom, follows new messages while the reader is at the end, and holds their place when they scroll up or load `Older`.
- **`Draft: field("Write a message").rest.linesUpTo(5)`** grows with what somebody types and sends on `Enter`.
- **`marked(says)` from `@fitzzero/quickdraw-ui/marks`** turns what people type into formatted text safely, without raw HTML.

## A server to begin with

It knows three people and five lines of a harbour log, and takes a second for each answer. So one sees everything that a real one can do to a page. `server.ts`, beside the folders of the parts:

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
const LOG: readonly string[] = [
  "08:15 · North gate opened",
  "09:40 · Nordlys tied up",
  "11:05 · Fuel dock opened",
  "13:20 · Low tide",
  "15:10 · Buoy lamp checked",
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
  more: (from: number): Promise<readonly string[]> => answer(LOG.slice(from, from + 2)),
};
```

## If you know another library

The names on the left are those of Material UI, MUI X, Joy UI and Base UI.

| There                                                              | Here                                                                                                                                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppBar`, `Toolbar`                                                | [The head of a page](#the-head-of-a-page), and `Header` in [the frame](#the-frame-of-an-app)                                                                                           |
| `Drawer`, `SwipeableDrawer`                                        | [The frame of an app](#the-frame-of-an-app). A finger doesn't pull it open or shut yet                                                                                                 |
| `BottomNavigation`                                                 | [The lower bar of a phone](#the-lower-bar-of-a-phone)                                                                                                                                  |
| `Breadcrumbs`                                                      | [Where one is](#where-one-is)                                                                                                                                                          |
| `Pagination`, `TablePagination`                                    | [The pages of a list](#the-pages-of-a-list), or [Show more](#show-more)                                                                                                                |
| `Stepper`, `MobileStepper`                                         | [Step by step](#step-by-step)                                                                                                                                                          |
| `Tabs`, `TabList`, `Tab`, `TabPanel`                               | [Tabs](#tabs): buttons in one box whose arrows show different states of another                                                                                                        |
| `Dialog`, `AlertDialog`, `Modal`, `ModalDialog`, `Backdrop`        | [A question](#a-question) and [Something new](#something-new)                                                                                                                          |
| `Menu`, `MenuItem`, `Dropdown`                                     | [A menu](#a-menu)                                                                                                                                                                      |
| `ContextMenu`                                                      | Not yet: today a menu opens at a button, not where one presses                                                                                                                         |
| `Popover`, `Popper`                                                | The same as a menu, with anything in it: `column.over("Page").below("More")`                                                                                                           |
| `Tooltip`                                                          | Not yet: a button with only a sign has a spoken name ([Buttons with a sign](#buttons-with-a-sign)), and shows no label at the mouse yet                                                |
| `Snackbar`, `Toast`                                                | [A note](#a-note), and [Copy](#copy) for a button that says "Copied" for a moment                                                                                                      |
| `Alert`, `AlertTitle`                                              | The message in [The head of a page](#the-head-of-a-page)                                                                                                                               |
| `LinearProgress`, `CircularProgress`, `Meter`                      | `meter` and `ring` in [Charts](charts.md#the-small-forms) for a known share; while something waits, a state says "One moment, please." ([A list from a server](#a-list-from-a-server)) |
| `loading` of a `Button`                                            | It says "One moment…", and `null` turns it off: [A question](#a-question) and [Show more](#show-more)                                                                                  |
| `Skeleton`                                                         | Not yet: until data is there, a `"loading"` state stands in its place ([A list from a server](#a-list-from-a-server))                                                                  |
| `IconButton`, `Fab`, `Badge`                                       | [Buttons with a sign](#buttons-with-a-sign)                                                                                                                                            |
| `SpeedDial`                                                        | A button that floats, and [a menu](#a-menu) `.above` it                                                                                                                                |
| `Chip`                                                             | [Small words](#small-words) on a page, and `choice.takes("search").several` in [a form](forms.md#every-input)                                                                          |
| `List`, `ListItem`, `Avatar`                                       | [A list from a server](#a-list-from-a-server)                                                                                                                                          |
| `AvatarGroup`                                                      | [Faces in a row](#faces-in-a-row)                                                                                                                                                      |
| `Card`                                                             | [Cards](#cards), and [A number with its change](#a-number-with-its-change) for a number on a dashboard                                                                                 |
| `ImageList`                                                        | [Photos](#photos)                                                                                                                                                                      |
| `Table`, `DataGrid`                                                | [A table](drawing.md#tables). No hand can pull a column wider, and a cell only turns into a field when code says so                                                                    |
| `Collapse`                                                         | [Something that folds](#something-that-folds): a button whose arrow says `"unfolds"`                                                                                                   |
| `Accordion`, `AccordionSummary`, `AccordionDetails`                | [Questions and answers](#questions-and-answers): the same in a `.many` list                                                                                                            |
| `TreeView`                                                         | [Folders](#folders): `.many` lists that unfold inside each other                                                                                                                       |
| `Timeline`                                                         | [What happened when](#what-happened-when)                                                                                                                                              |
| `Switch`                                                           | `toggle`, as in [Settings](#settings)                                                                                                                                                  |
| `Select`, `NativeSelect`                                           | `choice`: [Every input](forms.md#every-input). Add `.takes("search")` to filter by typing, and `.several` to pick more than one                                                        |
| `Autocomplete`                                                     | `choice.takes("search")` in [a form](forms.md#every-input), and [Find anything](#find-anything) inside a dialog                                                                        |
| `Slider`                                                           | `slider`: [Sliders](drawing.md#sliders). It lies, and has a single knob, so from one number to another takes two of them                                                               |
| `DatePicker`, `TimePicker`, `DigitalClock`                         | A field that takes [a day or a time](drawing.md#a-day-a-time-and-a-color). It opens the calendar or the clock of the device                                                            |
| `DateTimePicker`, `DateRangePicker`                                | Two of these fields beside each other: [Forms](forms.md#every-input)                                                                                                                   |
| `DateCalendar`                                                     | We don't want one as an input. A month open on the page is a page of its own, with a table of buttons                                                                                  |
| `VisuallyHiddenInput` in a `Button`                                | A field that takes [files or a picture](drawing.md#files-and-pictures). One can also drop them there                                                                                   |
| `Button`, `Link`, `Typography`                                     | `button`, `link`, and `title` or `text`: [What a box is](drawing.md#what-a-box-is), and `code` in [Lines of code](#lines-of-code)                                                      |
| `Box`, `Stack`, `Grid`, `Container`                                | `row`, `column`, `.wraps` and `.rest`: [How large it is](drawing.md#how-large-it-is)                                                                                                   |
| `Paper`, `Sheet`                                                   | A box, and [its look](looks.md#what-it-says-about-a-box)                                                                                                                               |
| `AspectRatio`, `CardMedia`                                         | `picture`: it always fills its box                                                                                                                                                     |
| `Gauge`, `SparkLineChart`, `LineChart`                             | [Charts](charts.md), and `sign` in [A number with its change](#a-number-with-its-change)                                                                                               |
| `ScrollArea`                                                       | Not yet: `.scrolls` uses the browser's own scroll bar today                                                                                                                            |
| `Icon`, `SvgIcon`                                                  | Not yet: use a word where there's room, or a sign such as `☰` ([Buttons with a sign](#buttons-with-a-sign))                                                                           |
| `Fade`, `Grow`, `Slide`, `Zoom`                                    | Not yet: rows that leave a list fade and glide by themselves, and overlays appear at once today                                                                                        |
| `Portal`, `FocusTrap`, `ClickAwayListener`, `NoSsr`, `CssBaseline` | Nobody needs them. The page does all of that by itself                                                                                                                                 |
| `useMediaQuery`                                                    | A page for a phone is drawn beside the one for a desk, and code shows the one that fits: [The frame of an app](#the-frame-of-an-app) and [The pages of a list](#the-pages-of-a-list)   |
| `Divider`, `Separator`                                             | We don't want one. A line says nothing, so it's a matter of [the look](looks.md#what-it-says-about-a-box): an `edge`, or a `shadow` that isn't soft                                    |
| `Menubar`, `NavigationMenu`                                        | We don't want one. Buttons in a row, each with [its menu](#a-menu), do the same                                                                                                        |
| `PreviewCard`                                                      | We don't want one. No finger and no key gets there, so let a press open something at the name                                                                                          |
| `Masonry`                                                          | We don't want one. Nobody knows in which order to read it                                                                                                                              |
