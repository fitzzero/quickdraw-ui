# Code for a drawing

[The drawing](drawing.md) says what is on a page. Code says what its boxes hold right now, and what a press does. [The small app](../README.md#use-it-in-an-app) has all of that once. The examples here are about the chat page of [the lab](lab.md): its [drawing](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/chats/drawing.ts), and its [whole code](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/chats/screen.ts).

## What each box gets

`fill(Drawing, "Chats", { ... })` gives a page whatever its drawing leaves open. The compiler asks for each value, and refuses one too many.

| In the drawing                                         | What code gives                                                                                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `title` or `text` without words, or with an `.example` | `"Ada"`. A number has to be text as well: `` `${count}` ``. Some of the words [can stand out, or lead somewhere](#words-that-stand-out) |
| `button("Save")`                                       | `() => save()`. With `null`, nobody can press it right now. With `onRead`, transient words such as `"Copied"` go back once read         |
| `button` without words                                 | `{ says: "Save", onPress: save }`, `on: true` for the tab one is on, and `onRead` for transient words such as `"Copied"`                |
| `link("Home")`                                         | `"/home"`, or `{ to: "/home", on: true }`                                                                                               |
| `field("Your name")`                                   | `{ value: name, onType: (text) => ..., onEnter: () => ... }`: [Fields](#fields)                                                         |
| `field("Add papers").takes("files")`, or `"picture"`   | `{ onFiles: (files) => ..., several: true }`: [Files and pictures](#files-and-pictures)                                                 |
| `choice("Choose a size")`, or `.row` / `.column`       | `{ value: size, options: SIZES, onChoose: (size) => ... }`: [Choices](#choices)                                                         |
| `choice("Bag", "Tag").several`                         | `{ value: extras, options: EXTRAS, onChoose: (extras) => ... }`, where `value` is `readonly Id[]`                                       |
| `toggle("Mute")`, `tick("Packed")`                     | `{ on: isMuted, onToggle: (on) => ... }`. With `onToggle: null`, nobody can turn it right now                                           |
| `slider`                                               | `{ value: loud, onChoose: (loud) => ... }`, and `least`, `most` and `step`: [Sliders](#sliders)                                         |
| A field, choice, toggle, tick or slider with a mistake | `wrong: "That's no address"` beside the other values: [What is wrong with a field](#what-is-wrong-with-a-field)                         |
| `picture`                                              | `{ src: "/ada.jpg", says: "Ada" }`, or nothing: [Pictures](#pictures). Or [a sketch](#what-code-draws-by-itself)                        |
| `row.many({ ... })`, or anything else with `.many`     | `each(items, (item) => ({ ... }))`: [Lists](#lists)                                                                                     |
| A button in the head of a table                        | `{ onPress: sort, sorted: "up" }`: [Tables](#tables)                                                                                    |
| A box in which others are only there in a state        | That state: `"empty"`, or several: `["online", "late"]`. For any other it's `null`. Beside other values it's called `is`                |
| Whatever lies `.over` something                        | `null` while it isn't there. Else an object with all that is in it, and with `onClose` or `onRead`. If it needs nothing, `true`         |
| A row, a text or a picture with an arrow               | `onPress`, as for a button                                                                                                              |
| `same("Chats.List")`                                   | An object with all that this part needs                                                                                                 |
| `same("Sidebar").as("signed out")`                     | The same, but no `is` for that state, and nothing for a box that is only there in another one                                           |
| Anything with `.disabled`                              | Nothing                                                                                                                                 |

**A sign says little to whoever can't see it.** So a button, a link or a switch that only shows one is called like its box: `"Open menu": button("☰")`. Where the same sign stands in each row of a list, code says whose it is: `More: { onPress: open, called: "Options for Passport" }`. [Which name one hears](accessibility.md#which-name-one-hears) has the rest.

**All boxes of a page stand in one object, however deep they lie,** each by its name: `{ Title: ..., New: ... }`, and not `{ Head: { Title: ... } }`. Only the rows of a list, what lies on top, and a part used again have an object of their own. When two boxes have the same name, it's their address on the page: `"Head.New"`.

**A menu can be asked for although its button is never there.** On a page that shows the sidebar `.as("signed out")`, nobody can open the menu at the name of whoever is signed in, so the menu isn't there either. But no type can say at which button a menu stands, so `fill` still asks for it, and `null` is enough. When the menu is in the sidebar as well, it can be `.onlyIn("signed in")` itself. Then nobody asks for it.

## A page with a state

```ts
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const ChatRow = (chat: Chat, set: Setter<State>): Fill<typeof Drawing, "Chat"> => ({
  is: chat.isOnline ? "online" : null,
  Name: chat.name,
  onPress: () => set(({ chats }) => ({ chats: toTop(chats, chat.id) })),
});

const chats: Screen<State> = {
  // What is true when the page opens.
  start: () => ({ chats: [], draft: "" }),
  // Live data. What it gives back runs when the page closes.
  follow: (set) => server.onChats((chats) => set(() => ({ chats }))),
  // What the boxes hold for a state.
  show: ({ chats, draft }, set) =>
    fill(Drawing, "Chats", {
      New: () => server.newChat(),
      List: chats.length === 0 ? "empty" : null,
      Chat: each(chats, ChatRow, set),
      Draft: { value: draft, onType: (text) => set(() => ({ draft: text })) },
      Ask: null,
    }),
};
```

- **`show` is called again whenever the state has changed.** The page then changes where something is different, and nowhere else. `show` itself changes nothing and loads nothing: that's for a press, and for `follow`.
- **When `show` fails, the page goes on with what it has shown last.** The error goes where all errors of a page go, and the next state is shown again. An item that a list can't show costs only its own row.
- **`set` takes a function.** That one gets what is true at that moment, also when an answer comes late, and gives back only what is new. It runs once for each press.
- **`follow` is for whatever comes by itself:** a server, a timer that notices a new day, or another tab.
- **To keep something over a reload,** write it in the function that `set` gets, for instance into `localStorage`, and read it in `start`.
- **`Fill<typeof Drawing, "Chat">`** is what one box needs, by its address. So a row, a dialog or a part can be a function of its own.
- **`Screen` comes from `/engine`.** A browser has a `Screen` as well, so without the import the compiler says `Type 'Screen' is not generic`.

`play(element, chats, { skin })` from `/web` shows it in an element, which needs a size. In a document or in a shadow root, there can be one page. What it gives back has `close()`, and more that stands below.

**An app that keeps its state somewhere else** hands over a page and no screen: `const page = play(element, fill(...), { skin })`, and then `page.show(fill(...))` for every change.

[Data from a server](data.md) has a list that is on its way, or can't come, and [Several pages](pages.md) all that it takes to go from one page to the next.

## Lists

- **An item is known by its `id`.** So a row stays the same one when it moves, with its focus. A text or a number is its own `id`.
- **A row runs again only when its item is another one,** or the third value of `each`, which all rows share. So an item gets replaced, never changed: `{ ...chat, name }`.
- **Whatever a row shows comes from its item, or from that third value.** For today's date, it's `each(plants, (plant, today) => ({ ... }), today)`. `set` is always the same one, so a row may also take it from around itself. When all rows need several things, put them into an object, and hand on the same one as long as nothing in it has changed.
- **Whoever can't see the page** hears what the list is called. That's the name of its box, or what you say: `{ ...each(chats, ChatRow, set), says: "Your chats" }`.
- **A row glides to its new place** when its list changes, and those that make room for it do so as well. One that comes fades in, and one that goes fades out. An app has nothing to do for that, because it's the `id` of an item that says which row is which. A row that goes from one list and comes in another one with the same change is still the same row when both lists stand directly in the same box. What one sees is what one presses, also on the way. And only what moves on the screen glides: older messages that come in above a chat move nobody, also when the one below them no longer has to say who wrote it. Whoever wants less motion gets everything at once. A look says how many milliseconds it takes: `many: { moves: 260 }` is for all lists, and `0` is at once. [`moves`](looks.md#what-it-says-about-a-box) can also be for the rows of a single one.
- **In a list that [scrolls from the end](drawing.md#lists-states-and-what-scrolls),** what one sends oneself comes into sight wherever one was, as long as it's in the state when the press is over. So show it at once, and let the server confirm it later. Until then it can stand in a list of its own, right after all others, and nobody sees it go over from there. For that it keeps its `id`, so the app gives it one, and not only the server. [`demo/talk`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/talk/screen.ts) does it like that.
- **A list of more than 200 rows** wants a height for them: [Speed](speed.md#long-lists).

## Tables

[A table](drawing.md#tables) is filled like any other boxes: its head once, and its rows with `each`.

```ts
import { button, drawing, row, screen, table, text } from "@fitzzero/quickdraw-ui/draw";

const Pier = drawing({
  Pier: screen({
    Boats: table.rest.scrolls({
      Head: row({ "By name": button("Boat").rest, Night: text.many }),
      Boat: row.many({ Name: text, Watch: text.many }),
    }),
  }),
});
interface Guest {
  readonly id: number;
  readonly name: string;
  /** Who is awake, night by night. */
  readonly awake: Readonly<Record<string, string>>;
}
interface Now {
  /** In the order in which one sees them. */
  readonly boats: readonly Guest[];
  readonly nights: readonly string[];
  readonly chosen: number | undefined;
}
const turned = ({ boats }: Now): Partial<Now> => ({ boats: [...boats].reverse() });
const pierOf = (now: Now, set: Setter<Now>): Filled =>
  fill(Pier, "Pier", {
    "By name": { onPress: () => set(turned), sorted: "up" },
    Night: each(now.nights, (night) => night),
    Boat: each(
      now.boats,
      ({ id, name, awake }, { nights, chosen }) => ({
        Name: name,
        Watch: each(nights, (night) => awake[night] ?? "Nobody"),
        on: id === chosen,
        onPress: () => set(() => ({ chosen: id })),
      }),
      now,
    ),
  });
```

- **The app sorts the rows,** and hands them on in that order. `sorted: "up"` or `"down"` at a button or a link of the head only says so: with an arrow behind its words, and to whoever can't see that.
- **`on: true` is for the row that somebody has chosen,** such as the one whose details stand beside the table. Every row can have an `onPress` as well.
- **Columns are a list in each row.** Give all rows the same items, in the same order, and hand them on in the third value of `each`. When one more comes, it's there in all rows at once.
- **Nobody measures anything.** When a word gets longer, all rows make room with the same picture, and whoever has scrolled down or to the side still sees the same rows and columns.
- **For more than 200 rows,** give them a height: [Long lists](speed.md#long-lists).

[`demo/moorings`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/moorings/screen.ts) has all of this: 1,000 boats that one can sort and choose, and a watch whose nights are columns.

## Fields

For every form input on one page—the full input table, saving with `quickdraw-core`, and ten recipes—see [Forms](forms.md).

- **`onEnter` can stay away.** With it, Enter does that. In a field [with many lines](drawing.md#fields-with-many-lines), Shift+Enter begins a new line then, and without it, Enter does.
- **With `onEscape`, that key is for the field,** and doesn't close the dialog around it.
- **`onLeave` comes when somebody has gone elsewhere,** once their press is over. When that press takes the field away, as "Save" does, it stays quiet, also when "Save" has to wait for the server. A menu that opens from the field, a dialog above it and another window only borrow the focus. And with a finger, nobody leaves a field by pressing a button.
- **With `onType: null`, nobody can type there right now,** for instance while there is no connection. The field keeps its words, the focus and the cursor. So whoever was writing goes on as soon as there is a function again. Until then, it tells code nothing: no `onEnter`, no `onEscape`, no `onLeave`.
- **Nobody gets pushed while a field grows.** Whoever is at the end of a chat above it stays there, and whoever has scrolled up sees the same as before.
- **`shown: true` is for a password that somebody wants to read,** after a press on a button such as "Show password". In a field that [takes a password](drawing.md#fields), one sees dots without it. The HTML that [a build writes](#a-page-that-is-there-before-its-script) never has one in it, and nothing that `watch` says does.
- **What a browser fills in is there at once.** Chrome tells no script about it before somebody has pressed something, so `onType` can come a bit later than the words. Whoever sends a form hears of all of it before.

### A day, a time and a color

In a field that [takes one of these](drawing.md#a-day-a-time-and-a-color), `value` is still text, and it's the same for everybody, however they write it themselves:

| `.takes(...)`            | `value`, and what `onType` gets                   |
| ------------------------ | ------------------------------------------------- |
| `"date"` or `"birthday"` | `"2027-03-12"`: the year, the month and the day   |
| `"time"`                 | `"18:30"`, from `"00:00"` to `"23:59"`            |
| `"color"`                | `"#2155c4"`, with six digits and in small letters |
| Nothing is chosen        | `""`                                              |

```ts
interface Trip {
  readonly from: string;
  readonly to: string;
}
const two = (count: number): string => `${count}`.padStart(2, "0");
/** The day that it is where the reader is. */
const dayOf = (now: Date): string =>
  `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

const From = ({ from }: Trip, set: Setter<Trip>) => ({
  value: from,
  onType: (day: string) => set(() => ({ from: day })),
  least: dayOf(new Date()),
});
const To = ({ from, to }: Trip, set: Setter<Trip>) => ({
  value: to,
  onType: (day: string) => set(() => ({ to: day })),
  least: from,
  wrong: to !== "" && to < from && "That's before you leave.",
});
```

- **Such text can be compared as it is,** and sorted: `to < from`.
- **`least` and `most` are the first and the last one that make sense,** written in the same way. The calendar offers nothing else then. But whoever types can still say another day, such as one in the year 27, and your code gets that one. So say what is `wrong` with it, and let your server look as well. A field that takes a `"number"` has them, too, but there a browser has nothing to offer.
- **A day is a day, and no moment.** It has no time and no time zone, so it's the same one in Tokyo and in Lima. `new Date("2027-03-12")` makes a moment of it, and that's still the 11th in half of the world. When you need a moment, ask for a day and a time, and put them together: ``new Date(`${day}T${time}`)`` is that moment where the reader is.
- **What day it is today depends on where one is.** So `dayOf` above asks for the parts one by one. `toISOString` says which day it is in Greenwich, and on an evening in Lima, that's tomorrow.
- **Half a day tells your code nothing.** While somebody is still typing, `onType` stays quiet, also in the middle of a year. It gets `""` once, when there was a whole day before and one part of it is gone.
- **A palette says each color that a hand comes across,** at most one for each picture. So tell your server once somebody has left the field, with `onLeave`, or when nothing new has come for a moment.
- **What isn't written like that counts as nothing,** such as `"12.3.2027"` or a day with a time behind it. The field shows its hint then, and [`watch`](#while-you-develop) says why.
- **With `onType: null`, nobody can choose either.** No browser leaves the focus on a color then, and Firefox takes it away from a day and a time as well. Whoever was there is back as soon as there is a function again.

### Files and pictures

A field that [takes files or a picture](drawing.md#files-and-pictures) never shows what somebody has given to it, so it has no `value`. Your code gets that once, whether they have chosen it, dropped it or taken a photo with their phone:

```ts
interface Boat {
  readonly photo: File | undefined;
  readonly papers: readonly File[];
}
const LARGEST = 10_000_000;

const Photo = ({ photo }: Boat, set: Setter<Boat>) => ({
  onFiles: ([file]: readonly File[]) => set(() => ({ photo: file })),
  wrong: photo !== undefined && photo.size > LARGEST && "That's larger than 10 MB.",
});
const Papers = (set: Setter<Boat>) => ({
  several: true,
  onFiles: (files: readonly File[]) => set(({ papers }) => ({ papers: [...papers, ...files] })),
});
```

- **`onFiles` gets a list, also of a single one,** and never an empty list. With `several: true`, that's everything that somebody gives at once. Without it, it's only the first.
- **Each of them is a [`File`](https://developer.mozilla.org/docs/Web/API/File) as every browser has it,** with a `name`, a `size` in bytes and a `type`. It goes to a server as it is: `fetch("/api/photo", { method: "PUT", body: file })`.
- **Show what has come,** because the field doesn't. A photo can stand in [a picture](#pictures) before any server has it: `{ src: URL.createObjectURL(file), says: "Your photo" }`. Make that address once, in `onFiles`, and never in `show`, or it's another one with every change. In rows, each file needs an `id` that you give to it, because two of them can have the same name.
- **A field for a picture only gets pictures,** whatever somebody drops there. That goes by what the device says about a file, and nobody has looked into it. So let your server do that. And not every browser can show every kind, such as the `image/heic` of an iPhone.
- **A folder isn't a file.** When somebody drops one, your code hears nothing of it.
- **With `onFiles: null`, nobody can give any,** for instance while the last ones are still on their way. No browser leaves the focus on such a field then, and whoever was there is back as soon as there is a function again.
- **What falls beside a field does nothing.** Without us, a browser would leave the page and show that file, and all that somebody has typed would be gone. An app that takes files anywhere else does so as on every page, with `dragover` and `drop`, and we leave those alone.

### What is wrong with a field

The drawing has [a text for that](drawing.md#fields), and code gives one thing: `wrong`, beside the other values of the field.

```ts
interface Form {
  readonly email: string;
  readonly hasLeft: boolean;
}
const Email = ({ email, hasLeft }: Form, set: Setter<Form>) => ({
  value: email,
  onType: (words: string) => set(() => ({ email: words })),
  onLeave: () => set(() => ({ hasLeft: true })),
  wrong: hasLeft && !email.includes("@") && "That's no address.",
});
```

- **As long as `wrong` has words, the text is there and says them,** the field looks like it, and whoever listens hears the sentence [when it comes](accessibility.md#what-comes-by-itself). With `undefined`, `false` or `""`, all of that is gone.
- **With `wrong: true`,** one sees the words that the drawing has.
- **The text asks for nothing,** and it has no state. So three fields of one page are wrong one by one, and in a list each row has its own.
- **When it's time to say it, you decide.** After `onLeave` is kinder than with the first letter, and when somebody presses "Send" it's all of them at once.
- **A `choice`, a `slider`, a `toggle` and a `tick` take it as well,** such as for "I have read the rules".

## Choices

Code says what there is to choose from, and what is chosen. [The drawing](drawing.md#choosing) only says what stands there until then.

```ts
type Size = "s" | "m" | "l";
const SIZES = [
  { id: "s", says: "Small" },
  { id: "m", says: "Medium" },
  { id: "l", says: "Large" },
] as const;

const Shirt = (size: Size | null, set: Setter<{ size: Size | null }>) => ({
  value: size,
  options: SIZES,
  onChoose: (id: Size) => set(() => ({ size: id })),
});
```

- **An option has an `id`, which your app knows, and in `says` what one reads.** A text or a number is both at once: `options: ["S", "M", "L"]`. When `says` is only a sign such as `"★"`, add `called: "3 stars"` so screen readers hear a name instead of the sign. One reads plain words there and nothing else, because the list belongs to the browser.
- **`onChoose` gets the `id` of the one that somebody has chosen.** With the arrow keys, that can be several right after each other. So an app that asks a server each time waits a moment first. Whoever takes the same one again has chosen nothing, and code doesn't hear of it.
- **Nobody goes back to nothing,** once something is chosen. Where they should, give them an option for it: `{ id: "none", says: "No shirt" }`.
- **Give the same array again as long as nothing in it is different,** and another one when something is. Then a change costs no more than with fields, however many choices there are. And a list that somebody has open stays open while its options change.
- **A page with many long lists opens as fast as one with fields.** Of more than 12 options, it has the others a moment later, and always before somebody can open the list. So a test that looks for one of them waits a moment, as `selectOption` of Playwright does by itself.
- **With `.takes("search")`, the choice filters `options` as somebody types,** putting answers that begin with the letters before answers that hold them further in. When a server searches instead, give `onSearch: (text, signal) => ...` and pass the answers that fit right now in `options`, or `undefined` while they are on their way (`empty` and `waiting` replace `"Nothing fits"` and `"One moment…"` when you want your own words). What somebody types isn't a value until they pick an answer; leaving without picking brings back what was chosen. With `.takes("search").several`, chosen `id`s and their labels stay as chips in the field even while `options` changes to another slice.
- **An open choice (`choice.row` or `choice.column`) takes the very same `{ value, options, onChoose }`.** So a desk screen can lay the answers open in a row while a phone screen keeps the closed list, and one function fills both.
- **With `.several`, `value` is an array of chosen `id`s (`readonly Id[]`),** and `onChoose` gets the new array in the order in which the options stand in `options`, or `[]` when none is chosen.
- **Keep an open choice to a handful of answers.** `watch` warns when an open choice is given 40 or more options, where a closed `choice` or a `many` list belongs.
- **`says`** stands there in the place of the words that the drawing has on a closed choice, and **`called`** is a name for whoever can't see it, as for a field.

| What code gives                                                             | What one sees                                                                                                                    |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `value: null`                                                               | The words of the drawing                                                                                                         |
| A `value` that none of the options has                                      | The same, and [`watch`](#while-you-develop) says so                                                                              |
| `options: undefined`, because they are still on their way, or an empty list | Nobody can open it                                                                                                               |
| `onChoose: null`                                                            | What is chosen, and nobody can change it right now                                                                               |
| Still the old `value`, after somebody has chosen something else             | The old one again, as in a field                                                                                                 |
| Options from a server that aren't what they should be                       | An option whose `says` is no text shows its `id`, and one without an `id` isn't there. Whatever they say is text, and never HTML |

## Sliders

[A slider](drawing.md#sliders) is a number between two others. Code says which ones, and gets the number that somebody has chosen:

```ts
interface Sound {
  /** What counts, and what the server has. */
  readonly loud: number;
  /** Where the knob is while somebody pulls it, and `null` at all other times. */
  readonly pulled: number | null;
}
const Loud = ({ loud }: Sound, set: Setter<Sound>) => ({
  value: loud,
  ...{ least: 0, most: 100, step: 5 },
  onChoose: (next: number) => set(() => ({ loud: next })),
  onMove: (next: number | null) => set(() => ({ pulled: next })),
});
const HowLoud = ({ loud, pulled }: Sound): string => `${pulled ?? loud} %`;
```

- **`onChoose` gets the number once somebody lets go of the knob,** and never one of those on the way there. So your server hears of a single one. It also gets the one of a press on the line, and of each key. With the arrow keys, that can be several right after each other, so an app that asks a server each time waits a moment first.
- **`onMove` can stay away.** It gets each number that the knob comes across while somebody pulls it, for a text beside it, or for a song that gets louder at once. None of them is chosen yet.
- **Once a pull is over, `onMove` gets `null`,** whatever has come of it. After a choice, `onChoose` comes first. So your code has the number by then, and the text beside the slider never goes back to the old one in between. When nobody has chosen anything, only the `null` comes, also when there was no number before: somebody has taken it back with Escape, has brought the knob back to where it was, or only wanted to scroll the page with their finger. Or your code has turned the slider off meanwhile. So `onMove` alone keeps where the knob is, as above, and `onChoose` has nothing to forget.
- **`value` and `onChoose` can also come from somewhere else,** such as from `editsOf` of [quickdraw-core](https://github.com/fitzzero/quickdraw). Then you only add `onMove`: `{ ...its.choice("loud"), onMove: (next) => set(() => ({ pulled: next })) }`.
- **Without `least`, `most` and `step`, it goes from 0 to 100, one by one.** Steps count from `least`. So from 0 to 10 in steps of 3, the last number is 9. On [schema.org](https://schema.org/PropertyValueSpecification), the three are called `minValue`, `maxValue` and `stepValue`.
- **While somebody holds the knob, it stays in their hand,** whatever code gives meanwhile. After that, one sees what code says.
- **`called` and `says` are both a name** for whoever can't see it, because nobody sees any words on a slider. With a label, it needs none.

| What code gives                                              | What one sees                                                   |
| ------------------------------------------------------------ | --------------------------------------------------------------- |
| `value: null`, because nobody has chosen yet                 | A line without a knob. The first press or key brings it         |
| A `value` that is less than `least`, or more than `most`     | The knob at that end, and [`watch`](#while-you-develop) says so |
| A `value` between two steps                                  | The knob at the nearest one, and `watch` says so                |
| A `value` from a server that is no number, such as `"30"`    | The same as with `null`, and `watch` says so                    |
| `onChoose: null`                                             | Where the knob is, and nobody can pull it right now             |
| Still the old `value`, after somebody has let go of the knob | The knob where it was before, as with a field                   |

## Words that stand out

In a `text` or a `title`, some of the words can be bold, a bit of code, or a link:

```ts
import { bold, code, link, words } from "@fitzzero/quickdraw-ui/draw";

const hint = words("Run ", code("bun dev"), " first. ", bold("Then tell everybody."));
const commit = code("4faeec6");
const gone = words("It's gone. ", link("Undo", undo), ", or see ", link("the plan", "/plans/7"));
```

- **They go wherever a text or a title takes its words,** alone or as `says` beside a press. In `words`, each piece is a text or one of the others. And bold words can have code in them: `bold(words("Run ", code("bun dev")))`.
- **A line ends in them as in any other text,** also in the middle of a bold piece, and in the middle of a long address.
- **Whoever can't see them hears the plain words,** and one finds and copies them as such. When somebody has the page translated, a bit of code stays as it is.
- **A button, a link, a field and a switch take plain words only,** because each of them is one thing. The compiler says so.
- **An answer that comes in bit by bit** can be put together anew each time. The page only writes what is different, and only draws the lines that have changed. What somebody has marked in it stays marked.
- **What somebody has typed is never read as HTML,** and nothing in there is looked at: `bold(name)` is bold, whatever the name is. Neither is anything that a server sends, whatever that looks like: only what these have made stands out. So keep the text in your state, and let `show` make the words of it.
- **How they look, [a look says](looks.md#words-that-stand-out).** Without a word about it, bold is bold, code has letters of one width on a quiet ground, and a link has a line below it.

### A link in a text

- **It leads where [a link of the drawing](pages.md#from-one-page-to-the-next-and-back) would,** and in the same way: your app hears of the press, and with Ctrl or the middle button the browser opens it beside the page. One can copy its address, and Tab goes to it.
- **With a function in the place of the address, a press calls that.** It's always the last one that code has given. With `null`, there are only words.
- **A text that is nothing but a link is a `link` in the drawing,** and its address goes to that box. The compiler says so. Whoever draws the page knows then that somebody can press something there.
- **In a row or a text that one can press as a whole, it's only itself.** A press on the link does what that says, and a press anywhere else is one on the row. In a `button` or a `link` that holds a text, it's only its words, because those are one thing.
- **No address runs anything.** One that begins with `https:`, `http:`, `mailto:` or `tel:` leads there, and so does one on your own site, such as `/plans/7`. Any other, such as `javascript:`, leaves only the words, and your app never hears of it. That goes for each link, so the address can come from anybody.

### What people type

`marked` makes such words of what somebody has typed in a chat, or of what an agent writes:

```ts
import { marked } from "@fitzzero/quickdraw-ui/marks";

const says = marked("See [the plan](/plans/7) or `bun dev`. **Today**, at https://example.com");
```

- **It knows four marks:** `**bold words**`, `` `a bit of code` ``, `[words](address)`, and an address alone that begins with `https://` or `http://`. Everything else stays as it was typed, also headings, lists, and the lines between two fences of ` ``` `.
- **Only what is certain is a mark.** Nothing in code is read any further. One that isn't closed in its line stays as it is, so an answer can come in letter by letter. And `x**2 + y**2`, `f(**all)` and ``don`t`` are no marks.
- **Where one reads an address, a link leads to that site.** With another address in its words, as in `[https://bank.example](https://other.example)`, it stays as it was typed. The same goes for several links that say an address together, and for a link with the words beside it. An address is what begins with `https://`, `http://` or `www.`. Any other words can lead anywhere: `[bank.example](https://other.example)` is a link like all others, and only the browser shows where it leads.
- **Keep what somebody has typed in your state,** and let the row make the words: `Says: marked(message.says)`. So they can still change it, and nobody hears their own message.

## Pictures

```ts
const face = { src: person.photo, says: person.name };
```

- **The picture fills its box,** cut to the round corners of that. With `fit: "whole"` one sees all of it.
- **Until it has come, and with `src: null`, the first letter of `says` stands there.** So nobody ever sees a hole, and nothing moves when it comes.
- **`says` is also what a screen reader says.** With `""`, the picture is only there for the eye. Right beside a text with the same name, nobody hears that twice.
- **A logo that one sees through** gets `letter: ""` as well. Otherwise its letter shows behind it in the HTML of a build, until the page runs.
- **A server on another address** has to allow that a page draws its pictures: `Access-Control-Allow-Origin`. It also hears who looks at your page, and when. So a picture whose address comes from somebody else is better loaded by your own server, and shown from there.
- **How large it can be** is one of the things that [it can't do yet](../README.md#what-it-cant-do-yet).

## What code draws by itself

A meter in each row, a small chart in a tile: the drawing says where it goes, as for any picture, such as `Level: picture.wide(120).high(10)`. Code gives it a sketch, and that's a function which gets a pencil.

```ts
import { faded, type Point, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";

const meter = (part: number): Sketch =>
  sketch(
    `${Math.round(part * 100)} % full`,
    (pen, { wide, high, paper }) => {
      const [y, thick] = [high / 2, high];
      const end = y + (wide - high) * part;
      pen.beam([y, y], [wide - y, y], { ink: faded(paper.ink, 0.14), thick });
      pen.beam([y, y], [end, y], { ink: 0x3f8fd8ff, thick });
    },
    { key: part },
  );
```

All of it counts in pixels from the corner of its box, and nothing goes beyond that. It scrolls and glides with its row, and lies below a dialog, because it's in the same picture as everything else. A pencil has four words, and what comes later lies on what was there:

| Word        | What it draws                                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pen.box`   | A flat box with a `fill`. With `edge` and `line` it has an edge inside, and with `round`, round corners                                       |
| `pen.beam`  | From one point to another, as `thick` as you say. With the same point twice, it's a dot. `until` is its color at the other end                |
| `pen.line`  | One line through many points, without any joint. Where a point is `undefined`, it has a gap                                                   |
| `pen.sheet` | All that lies between an upper and a lower edge, from the color `ink` to `until`. With `covers: 0`, it's light and only adds to what is there |

A beam or a line that has a `glow` shines so many pixels far, and `shine` says how bright that is, from 0 to 1. [Round things and their shadows](#round-things-and-their-shadows) come from two more words. This is a chart of the last hours. It hears where the mouse is, or a finger:

```ts
const rainOf = (hours: readonly number[], point: (hour: number | undefined) => void): Sketch => {
  let apart = 1;
  return sketch(
    `Rain of the last ${hours.length} hours`,
    (pen, { wide, high }) => {
      apart = wide / (hours.length - 1);
      const most = Math.max(...hours);
      const upper = hours.map((much, k): Point => [k * apart, high - (high - 4) * (much / most)]);
      const lower = upper.map(([x]): Point => [x, high]);
      pen.sheet(upper, lower, { ink: 0x3f8fd873, until: 0x3f8fd80d });
      pen.line(upper, { ink: 0x3f8fd8ff, thick: 2 });
    },
    { onPoint: (at) => point(at && Math.round(at[0] / apart)) },
  );
};
```

- **What a sketch says is for whoever can't see it.** With `""`, nobody hears of it. That's right when the same stands beside it in words.
- **With a `key`, it's only drawn again when that is another one.** Without it, each new function draws anew. So in a list, give it one.
- **Something can lie behind a whole page:** `fill(Drawing, "Chats", { ... }, { behind: sketch("", ...) })`. It lies above the ground, and below all boxes. There, `onPoint` only hears of a mouse that is on none of them. [A chart](charts.md#behind-a-page) and [a scene](scenes.md) can lie there as well, and somebody uses them wherever no box lies in between.
- **`page.redraw()` draws all sketches once more,** for a clock or for numbers that flow in. No box is worked out again for that, and `show` doesn't run. With `every: 33`, there are at most 30 pictures a second of that one, however often you ask.
- **A finger is there for as long as it's down.** One that goes to the side is for the sketch, and up and down it scrolls the page. When it goes beyond the edge, `onPoint` gets the nearest place that is still inside.
- **It's there before its script,** on paper, and without a graphics card. Then the same function writes an SVG.
- **When the function fails,** its box stays empty, and the console says why. Everything else goes on.

[`demo/meters`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/meters/sketches.ts) has all of this. For what changes over time, [there is a chart already](charts.md), and for things that stand in space, [a scene](scenes.md).

### Round things and their shadows

With `deep`, a beam and a line are tubes, and a dot is a ball. Light falls on them from the upper left. And with `covers: 1`, a `glow` is a soft shadow: it hides what is below it, where light only adds to that. This is a pin that sticks in a map:

```ts
import { faded, type Point, type Sketch, sketch } from "@fitzzero/quickdraw-ui/sketch";

export const pin: Sketch = sketch(
  "Here it is",
  (pen, { wide, high, paper }) => {
    const [foot, head]: [Point, Point] = [
      [wide / 2, high - 8],
      [wide / 2 - 6, 16],
    ];
    const shade = { ink: faded(paper.shadow ?? 0x000000ff, 0.4), thick: 0, covers: 1 };
    pen.beam(foot, [foot[0] + 26, foot[1] - 14], { ...shade, glow: 8 });
    pen.beam(foot, head, { ink: 0x9aa3b2ff, thick: 4, deep: 1 });
    pen.beam(head, head, { ink: 0xd8472fff, thick: 24, deep: 1 });
  },
  { key: "pin" },
);
```

- **`deep` goes from 0, which is flat, to 1.** Between the two, less light falls on it.
- **A line of many points is one tube,** however it bends. Several beams make one as well, when each begins where the last one ended.
- **A shadow is a shape of its own,** and you say where it lies. So draw it first, a bit to the right and down. Its `glow` counts from the middle of the line. For the shadow of something that is 24 `thick`, take about 20.
- **`shine` says how much it hides** right below the thing. A bright page needs less of it than a dark one. `paper.shadow` is the color of all shadows in your look, if that has some.
- **Whatever comes later lies on top.** For things that turn, sort them from the back to the front in each picture.

### Beside a box, and on top of a page

- **`rectOf("Card")` says where one sees a box right now,** counted from the corner of the sketch. It goes along with all that somebody scrolls, and a sketch that has asked is drawn anew then. So what you draw beside a box stays beside it.
- **`rectOf("Card", id)` is the box with this name in the row of that item,** also in a list in the rows of another one. A long list only has the rows around what one sees, and for all others nothing comes back.
- **A sketch can lie on a whole page:** `Trail: picture.over("Home")`. It knows the boxes of that page, too.
- **Hands go through it to what is below:** a press, a tap and the wheel. With an `onPoint` it keeps them, and so do a chart, a scene and an image. A sketch that is meant to cover the page goes into a `column` on top: `Cover: column.over("Home")({ Trail: picture.rest })`. In there, it only knows the boxes of that column.
- **One thing can go below one box and over the next.** One sketch lies `behind` the page and draws what the boxes hide, and one on top draws all the rest. Both ask `rectOf` for the same boxes, so they agree.

[`demo/toys`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/toys/crawler.ts) has all of it: a dog of sticks and balls that turns, and a caterpillar that crawls around the cards while the page scrolls.

### Words in a sketch

A pencil has no words, because a name in a chart is a box like any other: somebody can read it, press it, mark it and reach it with Tab. So it stands in the drawing, where it's [`placed`](drawing.md#where-it-stands), and the sketch says where it belongs:

```ts
import { button, drawing, picture, row, screen } from "@fitzzero/quickdraw-ui/draw";

const Harbour = drawing({
  Map: screen({ Sea: picture.rest, Boats: row({ Boat: button.many.placed }) }),
});
interface Boat {
  readonly id: number;
  readonly name: string;
  /** From 0 to 1. */
  readonly across: number;
  readonly down: number;
}
const seaWith = (boats: readonly Boat[]): Sketch =>
  sketch("Where all boats are", (pen, { wide, high, place }) => {
    for (const { id, across, down } of boats) {
      const [x, y] = [wide * across, high * down];
      pen.beam([x, y], [x, y], { ink: 0x3f8fd8ff, thick: 8 });
      place("Boat", [x + 10, y], { id, from: "left" });
    }
  });
const mapOf = (boats: readonly Boat[], open: (boat: Boat) => void): Filled =>
  fill(Harbour, "Map", {
    Sea: seaWith(boats),
    Boat: each(boats, (boat) => ({ says: boat.name, onPress: () => open(boat) })),
  });
```

- **`place` brings a box to a point,** counted from the corner of the sketch. `from` says which point of the box lies there, and without it, that's its middle. Of a list, `id` says which row. `much` is how much one sees of it, from 0 to 1, and `ink` gives the words of a `text` or a `button` another color than the look does.
- **Everything on the box goes along,** and it works where one sees it. No box is laid out or drawn anew for that, so it can move in every picture.
- **A box that gets no place in a picture isn't there:** nobody sees it, and no key gets to it.
- **A sketch knows the boxes beside it,** in the same page or the same row, and all that is in them.
- **`sizeOf("Boat", id)` says how large one is.** So two names never have to lie on each other.
- **`rectOf("Side")` says where any other box lies,** so a sketch behind a page can [stay beside it](#beside-a-box-and-on-top-of-a-page).
- **On paper, and before the script comes, they stand in their row.** Nobody can measure anything there. So that row has its room in the page. Whoever wants none for it lets it lie `.over` something. And a sketch behind the page that has such boxes isn't on paper at all, or each of them would lie on the wrong thing.

## Menus and dialogs

What lies on top is there as long as code gives it something, and gone with `null`. The same button can open it and close it again, because a press only changes the state:

```ts
const turn = (): void => set(({ open }) => ({ open: open === id ? null : id }));
```

- **A note such as "Saved" is read out** to whoever can't see it, [once and by itself](accessibility.md#what-comes-by-itself).
- **Give a note or a "Copied" button an `onRead`,** and it runs once after somebody has had time to read its words: 3 seconds plus 60 milliseconds per letter, and at least 20 seconds when a note holds something pressable such as "Undo" or a link. While a mouse, a finger or the focus is on any note, while a dialog lies in front, or while the tab is hidden, the clock stands still and begins anew afterward. [A note](parts.md#a-note) and [Copy](parts.md#copy) have both in full.
- **Give it an `onClose`,** and the page does the rest. A menu finds room for itself, closes with Escape and with a press beside it, and the arrow keys go through it. A dialog keeps the focus and gives it back. A screen reader hears at the button whether its menu is open.
- **One menu is enough for all rows of a list.** It opens at the row that somebody has pressed, and `show` fills it for that one. [`demo/menus`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/menus/screen.ts) has three kinds of them.

## Where the focus goes

One changes a title right where it stands when a field takes its place. Both are in the same box, each in a [state](drawing.md#lists-states-and-what-scrolls) of its own. Code only says which state it is, and what the field does:

```ts
interface Named {
  readonly title: string;
  /** What somebody types in place of the title, or null while it only stands there. */
  readonly draft: string | null;
}
const headOf = ({ title, draft }: Named, set: Setter<Named>) => {
  const save = (): void => set((now) => ({ title: now.draft || now.title, draft: null }));
  return {
    Head: draft === null ? "shown" : "changing",
    Title: title,
    Edit: () => set((now) => ({ draft: now.title })),
    "New title": {
      value: draft ?? "",
      onType: (text: string) => set(() => ({ draft: text })),
      onEnter: save,
      onEscape: () => set(() => ({ draft: null })),
      onLeave: save,
    },
  };
};
```

[`demo/members`](https://github.com/fitzzero/quickdraw-ui/blob/main/demo/members/screen.ts) is a page with such a title, and with a list of names that work the same.

- **The focus goes where one goes on,** and no app writes a line for that. Whoever presses "Edit" can type: the field has the focus, all of its words are marked, and a phone opens its keys. After Enter, the focus is on "Edit" again. It's the same whenever something goes with a press: the first field that has come in its place gets the focus, or without one the first thing that one can use.
- **It can also come a moment later,** when the app asks its server first: for two seconds at most, or until somebody presses, types or scrolls. But an iPhone only opens its keys for a field that is there when the press is over. So show it at once.
- **What others change takes the focus from nobody.** When the box goes that has it, it waits at the nearest one that is still there. No key does anything by mistake there, and Tab goes on from there.
- **Whoever has sent a message writes the next one:** when a press empties the field that somebody has come from, they go on in there, and with a finger they never leave it, so a phone keeps its keys open.
- **A button that is off can't have the focus,** in any browser. So while "Save" is off because the server has the words, the focus waits right beside it. When the button is on again within two seconds, as after an error, it has the focus again.

## While you develop

```ts
import { watch } from "@fitzzero/quickdraw-ui/checks";

play(element, chats, { skin: bones, checks: watch(console.warn) });
```

The page then says what is wrong with it, and what to do. Each thing comes once, with the name of its box:

- **Why it stays blank:** a number where text belongs, a value that code forgets or a server leaves out, an array without `each`, an element without a height, or a second page in the same document.
- **Why nobody can use something:** a field without `onType`, a choice without `options`, a slider that goes from 100 to 0, a button or input without a label or spoken name (including symbol-only choice options without `called`), a menu that nobody can close, or a `wrong` (`"…"` or `true`) with no visible mistake text on the page.
- **What costs too much, or looks wrong:** rows that run for nothing, a picture that one doesn't see, a style sheet that reaches in, or a box that covers a [chart](charts.md) or a [scene](scenes.md) behind the page.
- **Which numbers are none:** a lane of a chart or a thing in a scene with `NaN`, or a lane that goes below 0.

With [our own program](develop.md), an app that leaves the first step to it has all of that while somebody develops, and nothing of it once it's finished.

It says nothing while data is on its way: `each` takes `undefined` for its items until then. Leave `watch` out of what you ship. Without it, no app loads any of this.

## In an app with style sheets of its own

A rule such as `button { padding: 8px }` moves things on the page, and the engine doesn't know about it. So put the element into a shadow root:

```ts
const element = document.createElement("div");
element.style.height = "100%";
home.attachShadow({ mode: "open" }).append(element);
play(element, chats, { skin: bones });
```

## A page that is there before its script

For an app with [several pages](pages.md#what-a-build-writes), our own program does all of this. For any other one, a build or a server can write the page. Then people see it at once, and `play` takes it over as it is:

```ts
import { write } from "@fitzzero/quickdraw-ui/twin";

const { head, body } = write(fill(Drawing, "Chats", first), bones);
const html = `<head>${head}</head><body><div id="app" class="qd">${body}</div></body>`;
```

It has to be what `show` says for the first state, in the same skin. `write` needs no browser, and there is no script in what it writes.

- **`sheets` are the same style sheets as `head`, but as data,** for whoever writes their elements themselves, for instance with another `media`. Each has its `rules`, and says with `when` whether it's only for the day or the night. Its element needs `data-qd`, and `data-colors` as well where `isColors` is true. By that, `play` finds it.
- **Whatever one sees stays.** A picture that the browser has loaded already is there until the engine draws it itself.
- **Its letters are as large as somebody has set them,** and one can have it translated, also before the script comes.
- **So does what somebody has typed.** Code hears of it with `onType` as soon as it's there.
- **It can be older than the script,** when a server or a browser has kept it. It says which version of this package has written it, and for which drawing. When one of both is another one by now, `play` writes the page anew.
- **What draws it comes with a second script.** The page can name that one as well, and then it saves [a trip](speed.md#one-trip-less).
- **After a reload, the page begins where somebody was:** `play(element, chats, { skin: bones, at: history.state })`, with what `page.place()` has said before. Whoever has scrolled, pressed or typed before the script came stays where they are.

A few lines in the HTML can scroll a list there even earlier. They have to say how far they did, or it looks like a hand:

```js
list.scrollTop = kept;
list.dataset.scrolled = list.scrollTop;
```

`list` is the element that scrolls, and that's the one with the class `v`.

## Tests

In a browser, a test finds what is on a page as a screen reader does: a button is a `button`, a row of a list is a `listitem`, and a button that shows only ☰ is [called like its box](accessibility.md#which-name-one-hears). But a screen knows no browser. So a test can also call the functions of the state by themselves, and read a page as text:

```ts
const { body } = write(
  chats.show({ chats: [ada], draft: "" }, () => undefined),
  bones,
);
expect(body).toContain("Ada");
```

`open(chats, onChange)` from `/engine` runs a whole screen without any page: `show()` gives back what it shows right now, `onChange` hears when that is something else, and `close()` ends it.
