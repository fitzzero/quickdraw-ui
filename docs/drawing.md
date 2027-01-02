# The words of a drawing

A drawing says what is on a page, how large it is and where it stands. What happens there is [code](code.md), and what it looks like is [a look](looks.md).

It's one file with its imports and `export default drawing({ ... })`, and nothing else in it, no remarks either: a tool that writes the file would drop them. The compiler reads it. It refuses a wrong word, an arrow into nowhere, and a box that contradicts itself. The few mistakes that it can't see stand in the console of the browser, and the page stays empty.

<img src="pictures/letters.webp" width="414" alt="A page with a title and a button at the top, and below them a list of letters." />

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Letters: screen.wide(390).high(300)({
    Head: row({
      Heading: title("Letters").rest,
      Write: button("Write"),
    }),
    List: column.rest.scrolls({
      Letter: row.many({
        From: text("Ada").example.rest,
        Came: text("Monday").example,
      }),
    }),
  }),
});
```

## What a box is

Every box has a name, and then one of these words. All others follow with a dot, in any order: `row.many.high(72)`.

| Word                                                       | What it is                                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `screen({ ... })`                                          | A page. It stands at the top of the drawing, and what is in it goes from top to bottom. With `screen.row`, it goes from left to right.           |
| `row({ ... })`, `column({ ... })`                          | They hold other boxes, side by side or below each other. With `row.wraps({ ... })`, whatever doesn't fit beside the others begins the next line. |
| `table({ ... })`                                           | It holds rows, and all of them line up, column by column: [Tables](#tables).                                                                     |
| `box`                                                      | A plain box that holds nothing.                                                                                                                  |
| `title("Letters")`, `text("Monday")`                       | Words to read.                                                                                                                                   |
| `button("Write")`, `link("Home")`                          | Something to press. A link leads to another page, and code says to which address.                                                                |
| `field("Your name")`                                       | [Something to type into](#fields), one line high, or [as many as you say](#fields-with-many-lines). Its words stand there while it's empty.      |
| `choice("Choose a size")`                                  | [One or several out of a list](#choosing), which code gives: closed, or open on the page with `.row`, `.row.wraps`, `.column` and `.several`.    |
| `toggle("Mute")`, `tick("Packed")`                         | A switch, or a small box to check. `toggle("Mute").on` and `tick("Packed").on` are on.                                                           |
| `slider`                                                   | [A knob on a line](#sliders) that one pulls, for a number such as how loud. It shows no words.                                                   |
| `picture`                                                  | A photo, a face, an icon. Code says which one, and until then it's a cross.                                                                      |
| `same("Letters.Head")`                                     | The same part once more, by its address. Whoever changes the part changes it everywhere.                                                         |
| `model`                                                    | Something solid, in 3D. A page only shows its room so far.                                                                                       |
| `service`, `database`, `files`, `queue`, `job`, `external` | The parts of a back end, for a board. No page shows them.                                                                                        |

- **Each word goes once with a box.** Only `.onlyIn`, `.as` and `.to` can come more often.
- **Words in the brackets are what the page says.** Without any, code gives them: `Name: text`.
- **What only the app knows is an example,** and that word stands behind the others: `text("Ada").example`, and in the same way `title("Your trips").example` or `link("Lisbon").example`. So you can judge a list on a board, and the compiler asks code for the real names. In a page that runs, nobody ever sees the example.
- **A button, a link, a field, a choice, a toggle and a tick always say something,** because not everybody can see them. If the drawing leaves that open, the compiler asks code for it. Only a field, a choice, a toggle and a tick [with a label](#fields) need nothing more. A slider shows no words, so it's called like its label, or else like its box.
- **`button("Mine").on`** is the button or the link that somebody has chosen, such as the tab they are on. **`button("Send").disabled`** is there, but nobody can use it.
- **A button can hold others:** `button.row({ Face: picture, Name: text })`.
- **For depth,** there are `.thick(12)`, `.inFrontOf("Letters")` and `.behind("Letters", 400)`. The number says how far, and without one it's just clear of the other one. One sees that [from the side of a board](by-hand.md#look-around): on the same page, the box in front stands above everything that is in the other one, and a whole page floats above the board or lies below it. From the front, and in an app, nothing looks different.
- **`.turned(30, "left")`** turns a box or a page by so many degrees, around the line through its middle from top to bottom, and all that is in it turns along. With `"left"`, its front looks to one's left. One sees that from the side of a board as well, and only there.

## How large it is

Three sentences are the whole rule:

1. **Across, a box fills the one around it. Along, it's as large as what is in it.** So in a column it's as wide as the column and as high as its content, and in a row it's the other way round.
2. **`.wide(280)` and `.high(64)`** say it in pixels. In a column, no box gets wider than the column. In a row, it keeps its width, also where there is no room for it.
3. **`.rest`** takes all the room that the others leave. Several of them share it.

**In a row, whatever one reads or uses stands in the middle by itself:** words, a button, a link, a field, a choice, a toggle, a tick, a slider, and a picture with a height. A box that holds others gets as high as the row, and what is in it begins at the top. One more column puts that into the middle, too: `Column: column.rest({ "Column 2": column.at("left middle")({ ... }) })`.

<img src="pictures/sizes.webp" width="414" alt="Three rows and a column: one as large as its content, one with a size, one in which the words take the rest, and a column that takes what is left below." />

```ts
import { button, column, drawing, picture, row, screen, text } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Sizes: screen.wide(390).high(300)({
    "As its content": row({ One: text("One"), Two: text("Two"), Go: button("Go") }),
    "With a size": row.high(72)({ Face: picture.wide(48).high(48), Go: button("Go").wide(120) }),
    "The rest": row({ Name: text("All the room").rest, Go: button("Go") }),
    Below: column.rest({ Words: text("This one takes what is left below.") }),
  }),
});
```

- **`.rest` only goes with the direction in which the boxes follow each other:** across in a row, and down in a column. There, the box can't have a size or a place as well, and in a box that scrolls nothing takes the rest, because there is no end to the room. Only in `row.wraps`, both go: `row.wraps.scrolls` scrolls from top to bottom so each line has an end, and `.wide(300).rest` is at least 300 pixels wide and shares what is left of its line.
- **In `row.wraps`, whatever has no room left begins the next line,** with the same gap between lines as between boxes. When all cards say the same width and `.rest`, such as `Recipe: column.wide(300).rest.many({ ... })` in `Recipes: row.wraps.rest.scrolls({ ... })`, a shorter last line keeps the width of the cards above it, while one or two cards alone still share the whole line. Tags of any width, such as `Tag: button.many`, stand right beside buttons of their own such as `All: button("All")`.
- **A row with a height doesn't grow with its words,** unless [somebody has larger letters](accessibility.md#larger-letters-other-colors-another-language). With `.high(64)`, a long name that takes two lines runs over what is below it. So leave the height out, or make it large enough for the longest words. A list of more than 200 rows [needs one](speed.md#long-lists).
- **A text in a row is as high as the row,** with its words in the middle. One only sees that when a look gives it a `fill`, such as a small sign with a number on it. With a place across the row, it's only as high as its words: `Count: text("3").example.at("middle")`.
- **The room in a box and between boxes is a matter of the look.** No drawing says it.

### Words that end in "…"

- **`title("Weekend trip to the lighthouse").rest.lines(1)`** stays in one line and ends in "…" when there's no more room, instead of pushing its neighbors out.
- **`text("Milk, eggs, bread, coffee").linesUpTo(3)`** takes only as many lines as its words need, up to three, and ends in "…" after that.
- **Any `title`, `text`, `button` or `link`** can say `.lines(1)` or `.linesUpTo(N)`. Resting the mouse or focusing it with the keyboard shows all of its words in a small hint whenever some are cut off.

### Fields with many lines

- **`field("A few words about you").lines(6)`** is always six lines high.
- **`field("Write a message").linesUpTo(5)`** has one line at first, and grows with what somebody writes, up to five lines. A button beside it stays at its lower edge with `.at("bottom")`.
- **A field that is drawn higher than 64 pixels,** or takes the rest of a column, is for many lines as well. It needs no word for that.

Whatever has no room any more scrolls in the field. [What Enter does](code.md#fields) there, code says.

## Where it stands

`.at("top middle")` puts a box to a side, into a corner or into the middle. In each direction that the word names, the box is only as large as its content. Words in the middle have their lines in the middle, too.

| `.at(...)`                                                                                                                           | What it names   |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| `"left"`, `"right"`                                                                                                                  | only across     |
| `"top"`, `"bottom"`                                                                                                                  | only down       |
| `"middle"`                                                                                                                           | both directions |
| `"top left"`, `"top middle"`, `"top right"`, `"left middle"`, `"right middle"`, `"bottom left"`, `"bottom middle"`, `"bottom right"` | both directions |

**A page that also looks right on a desk** keeps its content in a column in the middle. `.wide(480)` is the most it gets, so on a phone it's as wide as that:

```ts
import { column, drawing, field, screen, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Profile: screen.scrolls({
    Middle: column.wide(480).at("top middle")({
      Heading: title("You"),
      Name: field("Your name"),
    }),
  }),
});
```

**`.placed`** is for a box whose place only code knows, such as the name of a line in a chart: `Name: button.many.placed`. The sketch that draws the chart [gives it one](code.md#words-in-a-sketch), and without a place it isn't there. On a board and in the lab, it stands in its row like any other.

## Lists, states, and what scrolls

- **`.many`** draws one, and any number can be there. Code gives the items.
- **`.scrolls`** says that a box can hold more than fits. A whole page can do it, too: `screen.scrolls({ ... })`. Whatever has to stay in sight, such as a bar at the top, stands beside the box that scrolls, and not in it. Space, Page Down and their like move the largest one of a page.
- **`.scrollsFromTheEnd`** opens at the last entry, such as the newest message of a chat. Whoever is at the end, or up to 24 pixels above it, sees what comes in there, and whoever has scrolled up sees the same as before, whatever comes in at both ends.
- **`.onlyIn("empty")`** is there only in that state of the box around it, and code says which one it is. A state has any name you like. Said twice, both have to hold: `.onlyIn("loading").onlyIn("slow")`.
- **`.states({ ... })`** says the same for all boxes in there:

<img src="pictures/states.webp" width="824" alt="The same page twice: with a list of lamps, and with the words for an empty one." />

```ts
import { button, column, drawing, row, screen, text } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Lamps: screen.wide(390).high(260)({
    List: column.rest.scrolls.states({
      filled: {
        Lamp: row.many({
          Name: text("Kitchen").example.rest,
          Off: button("Switch off").onlyIn("shining"),
        }),
      },
      empty: {
        Hint: text("You have no lamps yet.").at("middle"),
        Add: button("Add one").at("middle"),
      },
    }),
  }),
});
```

**A page can show a part always in one state:** `same("Sidebar").as("signed out")`, for instance where one signs in. Everything in the part that knows this state is in it, however deep, also in the parts that it shows itself. So code says nothing about it any more.

<img src="pictures/in-two-states.webp" width="824" alt="Two pages with the same sidebar. On the one with a list of plants, somebody is signed in, and their name stands at the lower end. On the other one, the sidebar always says &quot;Sign in&quot; there." />

- **Said twice, both hold:** `.as("signed out").as("loading")`. And what needs two states at once, such as the words "The server is slow", brings along the other one.
- **With `.as("wrong")`, a form shows its mistakes:** each [text for one](#fields) is there, and its field looks like that.
- **A menu goes with its button.** When a page never shows the button, the menu isn't there either.
- **When nothing in there knows such a state,** one sees the part as usual, and the compiler names the box.

## Fields

Three small words, and a form is one for everybody: `.for("Email")` says which field a text belongs to, `.takes("email")` what somebody types there, and `.onlyIn("wrong")` that a text is about a mistake.

<img src="pictures/fields.webp" width="824" alt="The same page twice: a form with a label above each field, and the same form with a mistake. There, the field for the address has a thick edge, and below it stands: That's no address." />

```ts
import {
  button,
  drawing,
  field,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Join: screen.wide(390).high(410)({
    Heading: title("A berth for your boat"),
    "Email label": text("E-mail address").for("Email"),
    Email: field("you@example.com").takes("email"),
    "Email mistake": text("That's no address.").for("Email").onlyIn("wrong"),
    "Password label": text("Password").for("Password"),
    Password: field.takes("new password"),
    "Password hint": text("At least 8 letters or signs.").for("Password"),
    Row: row({
      "Storms label": text("Tell me when a storm comes").for("Storms").rest,
      Storms: toggle,
    }),
    Send: button("Join"),
  }),
});
```

- **A text before its field is the label.** Whoever can't see the page hears it as the name of the field, and a press on it goes into the field. A switch can have one as well, and there a press turns the switch. With a label, neither of them needs words of its own.
- **A text after it is a hint,** which one hears after the name.
- **With `.onlyIn("wrong")`, it says what is wrong with that field,** and it's only there for as long. That's no state of the box around it: [code says it for each field by itself](code.md#what-is-wrong-with-a-field). The field gets a thicker edge meanwhile, in the color that [the look](looks.md#what-it-says-about-a-box) has for that.
- **`.for("Email")` means the nearest field with that name,** so each page can have its own `Email`. And in the rows of a list, a text is for the field in its own row.
- **With `.takes("email")`, a phone shows the right keys,** and the browser offers what it knows: an address, a name, a saved password, or the code from a message. Without it, a browser fills in nothing.
- **Nobody sees a password.** There's a dot for each letter, until [code shows it](code.md#fields). It always has one line.
- **For a day, a time or a color, a press opens what the device has for that,** such as its calendar: [A day, a time and a color](#a-day-a-time-and-a-color).
- **For files and pictures, a press opens the files of the device,** and one can also drop some on the field: [Files and pictures](#files-and-pictures).

None of these words is only ours. Each has its place in [the list of HTML](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill) that browsers, phones and password managers read, and most of them have a name on [schema.org](https://schema.org/):

| `.takes(...)`    | `autocomplete`                                                  | On a phone                                       | schema.org        |
| ---------------- | --------------------------------------------------------------- | ------------------------------------------------ | ----------------- |
| `"name"`         | `name`                                                          | Each word begins with a capital letter           | `name`            |
| `"first name"`   | `given-name`                                                    | Each word begins with a capital letter           | `givenName`       |
| `"last name"`    | `family-name`                                                   | Each word begins with a capital letter           | `familyName`      |
| `"user name"`    | `username`                                                      | Nothing is corrected                             | `alternateName`   |
| `"email"`        | `email`                                                         | Keys for an address, and nothing is corrected    | `email`           |
| `"phone"`        | `tel`                                                           | Keys for a phone number                          | `telephone`       |
| `"web address"`  | `url`                                                           | Keys for a web address, and nothing is corrected | `url`             |
| `"password"`     | `current-password`                                              | Dots                                             |                   |
| `"new password"` | `new-password`                                                  | Dots                                             |                   |
| `"code"`         | `one-time-code`                                                 | Digits                                           |                   |
| `"street"`       | `address-line1`, or `street-address` in a field with many lines |                                                  | `streetAddress`   |
| `"postcode"`     | `postal-code`                                                   |                                                  | `postalCode`      |
| `"city"`         | `address-level2`                                                |                                                  | `addressLocality` |
| `"region"`       | `address-level1`                                                |                                                  | `addressRegion`   |
| `"country"`      | `country-name`                                                  |                                                  | `addressCountry`  |
| `"company"`      | `organization`                                                  |                                                  | `legalName`       |
| `"job title"`    | `organization-title`                                            | Each word begins with a capital letter           | `jobTitle`        |
| `"number"`       | `off`                                                           | Digits, and a sign for parts of one              | `value`           |
| `"search"`       | `off`                                                           | Enter says "Search"                              | `query`           |
| `"date"`         | `off`                                                           | Its calendar                                     | `startDate`       |
| `"birthday"`     | `bday`                                                          | Its calendar                                     | `birthDate`       |
| `"time"`         | `off`                                                           | Its clock                                        | `startTime`       |
| `"color"`        | `off`                                                           | Its palette                                      | `color`           |
| `"files"`        | `off`                                                           | Its files, its pictures and its camera           | `associatedMedia` |
| `"picture"`      | `off`                                                           | Its pictures and its camera                      | `image`           |

- **A contract with your server is easiest to read when its columns have the names of the last one:** `givenName`, `postalCode`, `telephone`. Whoever reads it knows them already.
- **An `"email"` right before a `"password"` is a `username` for the browser,** because it wants to know who has that password.
- **There's no word for the number of a credit card.** That belongs into the form of whoever takes the money, and not into yours.
- **For the last day or time of something,** schema.org says `endDate` and `endTime`.

[Something new](parts.md#something-new) is a dialog with such a field, to take with the code behind it.

### A day, a time and a color

Every device has something of its own for these: a calendar, a clock, a palette. A press anywhere in the field opens that. So everybody knows their way in it, and nobody has to guess in which order to write a date.

<img src="pictures/days.webp" width="824" alt="The same page twice: a form with two days beside each other, a time and a color. At first, each field says what it's for, with a small triangle at the right end of the days and the time, and an empty round at the end of the color. Then they say 12 March 2027, 2 March 2027, 18:30, and a blue whose round is filled. The second day has a thick edge, and below it stands: That's before you leave." />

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
  Away: screen.wide(390).high(400)({
    Heading: title("While you're away"),
    Row: row({
      Column: column.rest({
        "From label": text("From").for("From"),
        From: field("Choose a day").takes("date"),
      }),
      "Column 2": column.rest({
        "To label": text("To").for("To"),
        To: field("Choose a day").takes("date"),
      }),
    }),
    "To mistake": text("That's before you leave.").for("To").onlyIn("wrong"),
    "Quiet label": text("When does your day end?").for("Quiet"),
    Quiet: field("Choose a time").takes("time"),
    "Ink label": text("Your color in the calendar").for("Ink"),
    Ink: field("Choose a color").takes("color"),
    Save: button("Save"),
  }),
});
```

- **One reads a day as one writes it oneself:** "12 March 2027", "12. März 2027" or "2027年3月12日", whatever language the page has. Where that has no room, it has fewer letters: "12 Mar 2027", and then "12/03/2027".
- **Your code always gets the same,** such as `"2027-03-12"`: [what it gets, and what it can ask for](code.md#a-day-a-time-and-a-color).
- **On a computer, one can also type it.** With the focus, the field shows the parts of a date for that, as the browser has them, and Space opens the calendar.
- **It says at its end that something opens there:** a day and a time with the triangle that [a choice](#choosing) has, and a color with itself, in a round.
- **Its hint goes as soon as something is chosen,** as in every field. So give it a label when there are several, or nobody knows any more which day is which.
- **These always have one line,** however high you draw them.
- **For a day and a time,** and for the first and the last day of something, take two fields beside each other. On a phone, that's easier than one for both.

### Files and pictures

Nobody types in such a field. A press anywhere in it opens the window in which a device shows somebody's files, and on a phone, one can also take a photo there. On a computer, one can drop files on the field as well.

<img src="pictures/files.webp" width="824" alt="The same page twice: a form with a high field for a photo and a lower one for papers, each with a plus at its right end. At first, they say: Choose a picture, or drop one here. Add papers. Then the high field has a thick edge, and below it stands: That's larger than 10 MB. And above the lower one stand two rows, Insurance.pdf and Plan of the deck.png, each with a button that says Remove. Both fields still say the same." />

```ts
import { button, drawing, field, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Boat: screen.wide(390).high(490)({
    Heading: title("Your boat"),
    "Photo label": text("Photo").for("Photo"),
    Photo: field("Choose a picture, or drop one here").takes("picture").high(80),
    "Photo mistake": text("That's larger than 10 MB.").for("Photo").onlyIn("wrong"),
    "Papers label": text("Papers").for("Papers"),
    Paper: row.many({ Name: text.rest, Drop: button("Remove") }),
    Papers: field("Add papers").takes("files"),
    Save: button("Save"),
  }),
});
```

- **`"files"` takes anything, and `"picture"` only pictures.** A device shows nothing else for that, and whatever else somebody drops there does nothing.
- **The field always says the same,** and never what somebody has given to it. That stands where you draw it: the papers above are rows, and a photo can be [a picture](code.md#pictures). So one can always give the next one, or the same one again.
- **It has a plus at its end,** because something comes in there.
- **A high field is easier to hit** with a file. It still has one line, in its middle.
- **While somebody holds a file over it, it looks as it does below the mouse,** when [the look](looks.md#what-it-says-about-a-box) has a color for that.
- **How many it can be at once, [your code](code.md#files-and-pictures) says,** and also what is wrong with one.

## Choosing

`choice("Choose a size")` is a field in which one chooses, and doesn't type. A press opens the list that the device has for that: a wheel on an iPhone, and the browser's own list on a computer. So everybody knows their way in it, also with keys alone, and whoever can't see it.

<img src="pictures/choices.webp" width="824" alt="The same page twice, with a small triangle at the right end of a field for the size of a shirt. At first, it says: Choose a size. Then Medium is chosen, and below it stands: None of these is left." />

```ts
import { button, choice, drawing, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Order: screen.wide(390).high(230)({
    Heading: title("A shirt for the crew"),
    "Size label": text("Size").for("Size"),
    Size: choice("Choose a size"),
    "Size mistake": text("None of these is left.").for("Size").onlyIn("wrong"),
    Send: button("Order it"),
  }),
});
```

- **What there is to choose from comes from code:** [Choices](code.md#choices). On a board, in the lab and in "Try", it's "First", "Second" and "Third", unless the drawing gives example options such as `choice("Small", "Medium", "Large").row`.
- **With `.takes("search")`, one types a few letters and picks out of hundreds or thousands:** `Who: choice("A name").takes("search")`, and with `.several`, each chosen answer stands as a removable chip in the field (`Guests: choice("Names").takes("search").several`) and wraps onto the next line when the field fills up.
- **With `.row` or `.column`, all answers lie open on the page,** side by side or below each other, so one sees them at once and takes one with a single press. With `.row.wraps`, answers that don't fit beside each other go on in the next line, such as `Tags: choice("Wood", "Sail", "Oars").row.wraps.several`. On a wide screen a choice can lie open as `.row`, and on a phone the same `Size` can stay closed without changing a line of code.
- **With `.several`, one can take any number of them,** or none at all: `Extras: choice("Bag", "Tag").several`. Without `.row`, they stand in a column, each with a tick before its words.
- **For a single box to check,** such as "I have read the rules" or a row in a list, there is `tick("I've read the rules")`. It works like a `toggle` and takes the same `{ on, onToggle }` from code, with a tick in a square instead of a track and knob.
- **A label, a hint and a mistake belong to it as to [a field](#fields).**
- **A closed choice is as wide as a field would be there,** and never as wide as the longest of all that is in it. So nothing moves when somebody chooses something else. Words that have no room end before the triangle.
- **A closed choice looks like the fields of [your look](looks.md),** until that says something else about a `choice`. An open one draws a circle or a tick before each answer, or [a bar of buttons](looks.md#where-a-look-says-something) when the look dresses `Size.Option`.

What somebody chooses often has a name in a standard already. Then take that as its `id`, and nobody has to translate it, on your server or anywhere else:

| What somebody chooses | Such as    | Whose names these are | schema.org       |
| --------------------- | ---------- | --------------------- | ---------------- |
| A country             | `"DE"`     | ISO 3166-1            | `addressCountry` |
| A currency            | `"EUR"`    | ISO 4217              | `currency`       |
| A language            | `"pt-BR"`  | BCP 47                | `inLanguage`     |
| A day of the week     | `"Friday"` | schema.org            | `dayOfWeek`      |

A list of your own, such as the sizes of a shirt, is an [`Enumeration`](https://schema.org/Enumeration) there.

## Sliders

How loud, how bright, how much: nobody types that as a number. With a `slider`, one pulls a knob along a line, or presses the line where the knob should be.

<img src="pictures/sliders.webp" width="824" alt="The same page twice: under the word Loudness a line with a knob on it, and below that two lamps, each with a line of its own. At first, the knob for the loudness stands at a third of its line, the one of the kitchen near the end, and the line of the hall has none. Then the loudness is much further to the right, its line has a thick edge, and below it stands: The neighbors are asleep." />

```ts
import { button, drawing, row, screen, slider, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Evening: screen.wide(390).high(360)({
    Heading: title("A quiet evening"),
    "Loud label": text("Loudness").for("Loud"),
    Loud: slider,
    "Loud mistake": text("The neighbors are asleep.").for("Loud").onlyIn("wrong"),
    Lamp: row.many({ Name: text("Kitchen").example.wide(90), Bright: slider.rest }),
    Save: button("Save"),
  }),
});
```

- **From where to where it goes, [your code](code.md#sliders) says,** and how far it is from one number to the next. On a board, in the lab and in "Try", it's from 0 to 100, and the knob begins in the middle. In a list, the lab and "Try" also show it at the first number, and without any number.
- **It shows no words,** and the brackets behind it stay away. A text before it says what it's for, as for [a field](#fields), and there can be a hint and a mistake as well. Without such a label, whoever can't see it hears the name of its box, such as "Loud". Only one that is called `Slider` or `Slider 2` has to get a better name from code.
- **A press on the line brings the knob there,** and one can go on pulling. With the keys, an arrow is one step, Page Up and Page Down are several, and Home and End are both ends. Escape takes back what one is just pulling.
- **A finger that goes up or down scrolls the page,** also when it has begun on a slider. Only to the side, it pulls the knob.
- **Nobody sees the number.** Where it matters, a text beside the slider says it, and code can write it there [while somebody pulls](code.md#sliders). And where somebody wants to say exactly 37, take a field that `.takes("number")`.
- **In a row, it's 120 pixels wide,** unless you say `.wide(200)` or `.rest`. In a column, it's as wide as that.
- **It looks like the switches of [your look](looks.md#a-slider),** until that says something about a `slider`.

## Tables

In a `table`, all rows line up. What stands in it are rows, as everywhere: the first boxes of all rows are the first column, the second ones are the second, and so on.

<img src="pictures/tables.webp" width="584" alt="A page with a table of boats: a head with four columns, and three rows below it. The names of the boats take the room that is left. Whether somebody has paid is a word in some rows and a button in another one, and the lengths stand at the right of their column." />

```ts
import { button, drawing, row, screen, table, text } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Harbour: screen.wide(560).high(300)({
    Boats: table.rest.scrolls({
      Head: row({
        "By name": button("Boat").rest,
        "By home": button("Home port"),
        Fee: text("Paid"),
        Long: text("Length").wide(70).at("right"),
      }),
      Boat: row.many.high(56)({
        Name: text("Nordlys").example,
        Home: text("Tromsø").example,
        Paid: text("Yes").onlyIn("paid"),
        Ask: button("Ask").onlyIn("due"),
        Length: text("12.4 m").example.at("right"),
      }),
    }),
  }),
});
```

- **The first row is the head,** unless it's one of many, and it says how wide each column is: `.wide(70)`, or `.rest` for the room that the others leave. When it says nothing, the column is as wide as the widest thing in it. Without a head, the first row that says something counts.
- **A side in the head is only for its own words.** `.at("right")` puts them to the right of their column, and the rows below say that for theirs.
- **With `.scrolls`, the head stays,** and all other rows go below it. So they do with `.scrollsFromTheEnd`.
- **Boxes that are there in different [states](#lists-states-and-what-scrolls) share a column,** such as "Yes" and a button in its place. When a box isn't there, its column stays.
- **Code can give the columns:** `Night: text.many` in the head and in each row is a column for [each of its items](code.md#tables).
- **When there is too little room, words go on in the next line,** and their row gets higher. No column gets narrower than its longest word or than its number. Whatever is still too wide goes to the side, together with its head, and the page stays where it is.
- **In a row that is only high enough for one line, words stay in one,** unless the head gives the column a smaller width. So in a long table with `row.many.high(48)`, a column is never narrower than the widest thing that somebody has seen in it.
- **Rows can also stand in a box that holds some of them,** such as all rows of a day below its name. They line up with all others.
- **No cell goes over several columns,** and in an app nobody can pull a column wider.

## What lies on top

**`.over("Letters")`** lifts a box out of the row or the column. It lies on that one, takes no room there, and covers it, unless it has a size or a place.

- **In the middle of a page, or along its left or right side, it's a dialog.** The page below it gets darker, nobody can use that meanwhile, and Escape closes it.
- **At a button, it's a menu:** `column.over("Letters").below("More")`. `above`, `rightOf` and `leftOf` work the same. It's as far away as the look says, or as a number behind the name does: `.below("More", 20)`. Their left edges are in line, and with `.at("right")` or `.at("middle")` it's their right edges or their middles. Beside a button, it's `"top"`, `"middle"` or `"bottom"`. Without a width it's as wide as its content, and at least as wide as its button. Where there is no room, it goes to the other side, and it never leaves the page. It goes along when somebody scrolls, and nobody sees it while nobody sees its button. The button can also stand in a part that lies on its own and that the page shows, such as `Bar: row({ ... })` beside the screens: then it's `.below("Bar.More")`.
- **Anywhere else it's only a box on top,** such as a note at the lower edge: `row.over("Letters").at("bottom middle")`. Whoever can't see a note [hears it](accessibility.md#what-comes-by-itself).
- **It's never larger than the window,** and on a phone, that ends where the keys begin. When there is too little room, the boxes in it that scroll get smaller first, so its title and its buttons stay in sight. Without such a box, all of it scrolls. A height is the most that it can have: `column.high(400).over("Letters")` is lower when less is in it.

[A question](parts.md#a-question), [a dialog with a field](parts.md#something-new) and [a menu](parts.md#a-menu) are there to take, with the code behind them.

<img src="pictures/on-top.webp" width="824" alt="The same page twice: with a menu open below its button, and with a dialog in the middle, below which the page is darker." />

```ts
import { button, column, drawing, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Letter: screen.wide(390).high(300)({
    Bar: row({
      Heading: title("From Ada").rest,
      More: button("More").to("Menu", "opens"),
    }),
    Words: text("Come and see the harbour."),
    Menu: column.over("Letter").below("More").at("right")({
      Answer: button("Answer"),
      Delete: button("Delete").to("Sure", "opens"),
    }),
    Sure: column.wide(280).over("Letter").at("middle")({
      Question: title("Delete this letter?"),
      Yes: button("Delete it").to("Sure", "closes"),
      No: button("Keep it").to("Sure", "closes"),
    }),
  }),
});
```

## Arrows

`.to("Sure", "opens")` is an arrow from this box to another one. The second word is free: "opens", "closes", "goes there", "writes to". It's for whoever reads the drawing, and for whoever [tries it](by-hand.md#try-it) without any code. In an app, code says what a press does.

- **Two or more buttons in one box whose arrows lead to different states of one other box become [tabs](parts.md#tabs):** `Mine: button("Mine").to("My name", "shows")` and `Team: button("Team").to("Members", "shows")`, where `My name` is `.onlyIn("mine")` and `Members` is `.onlyIn("team")` inside `Pane`. The button of what one sees is `on` by itself (when code passes `on`, that counts), Tab stops once at the row, and the arrow keys, Home and End switch tabs.
- **A button whose arrow says `"unfolds"` (or `"folds"`) to a box that is only in a state becomes [something that folds](parts.md#something-that-folds):** `Question: button("What does it cost?").example.to("Answer", "unfolds")`. It tells a screen reader whether that part is open, also in each row of a `.many` list.

From one box to another there is only one arrow, because two couldn't be told apart. An arrow also makes a box something that one can press. A row with an arrow needs an `onPress` from code, as a button does.

An arrow in a part counts on every page that shows it, and each page means its own. In a bar that all pages show, `More: button("More").to("Home.Menu", "opens")` opens `Shop.Menu` on the page `Shop`, if there is one.

## Names and addresses

- **A box is called what it is:** `Heading`, `Letter`, `"Your name"`. Whoever can't see the page [hears some of these names](accessibility.md#which-name-one-hears), such as that of a button with only a sign. It begins with a capital letter, because small ones such as `value` and `on` are words of `fill`, and more of those come with time. So the compiler refuses all of them. There is no `. : , /`, no quote and no `->` in it, and it's no number alone. No two boxes beside each other have the same one.
- **An address is the way to a box:** `Letters.Head.Write`. In a drawing and in code, the last name is enough as long as no other box has it: `Write`. When two do, say a bit more: `Head.Write`. For whatever in your code names a box, `Address<typeof Drawing>` from `/draw` is the type of all of them.
- **A box called `Row` or `Column` shows nothing itself,** also with a number behind it, such as `Column 2`. It only puts others in order, and a board makes one when somebody draws beside a box. With any other name, and when it's one of many, `bones` draws an edge around it.
- **A plain box called `Main`, `Header`, `Footer` or `Nav` becomes that element in the HTML,** so a screen reader can go straight to it. The first one on the page counts, outside of lists and of what lies on top. `Header` and `Footer` only count outside of `Main`. Without a `Main`, the whole page is one, and they stay plain boxes.

## The same as text

People and agents on a board write a drawing as [short text](short-text.md), one line a box. It says the same.
