# Forms

Every input that a form needs comes with the bones: plain and complete without any look, used the way each device does it best, and saved with one line when paired with `quickdraw-core`. All of them—together with the ten recipes below—run live on the [Every input](https://fitzzero.github.io/quickdraw-ui/#every-input/Every+input) page of the lab ([`drawings/every-input.ts`](https://github.com/fitzzero/quickdraw-ui/blob/main/drawings/every-input.ts)).

<img src="pictures/forms.webp" width="824" alt="The same form twice: first ready to fill with an e-mail address field, a shirt size choice, an arrival day, a papers files field, a storm alerts switch, a harbour rules tick, and a quiet hours loudness slider; then filled in, with mistakes shown below the inputs that failed." />

```ts
import {
  button,
  choice,
  column,
  drawing,
  field,
  row,
  screen,
  slider,
  text,
  tick,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Berth: screen.wide(390).high(780)({
    Heading: title("Book a berth"),
    "Email label": text("E-mail address").for("Email"),
    Email: field("you@example.com").takes("email"),
    "Email mistake": text("That's no address.").for("Email").onlyIn("wrong"),
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    "Size mistake": text("None of these is left.").for("Size").onlyIn("wrong"),
    "Day label": text("Arrival day").for("Day"),
    Day: field("Choose a day").takes("date"),
    "Papers label": text("Papers").for("Papers"),
    Papers: field("Add files").takes("files"),
    Row: row({
      "Storms label": text("Storm alerts").for("Storms").rest,
      Storms: toggle,
    }),
    Rules: tick("I have read the harbour rules"),
    "Rules mistake": text("Please tick to go on.").for("Rules").onlyIn("wrong"),
    "Loud label": text("Quiet hours loudness").for("Loud"),
    Loud: slider,
    "Loud mistake": text("Too loud for the harbour.").for("Loud").onlyIn("wrong"),
    Save: button("Save"),
  }),
});
```

## Every input

"Recipe" means it needs no extra language word: it is drawn out of the boxes already here, and stands in [Recipes](#recipes) and in the lab.

| What somebody does                                      | In MUI, MUI X, Joy and Google Forms                                                                 | Here                                                                      | Notes                                                                                                |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| writes a few words                                      | `TextField` in three variants, `Input`, "Short answer"                                              | `field`                                                                   | built in                                                                                             |
| writes a paragraph                                      | `TextField multiline`, `TextareaAutosize`, `Textarea`, "Paragraph"                                  | `field, 4 lines` or `up to 5 lines` (`lines(4)`, `linesUpTo(5)`)          | built in                                                                                             |
| reads what it's for, and what's wrong                   | `FormControl`, `FormLabel`, `InputLabel`, `FormHelperText`                                          | a text `for` the field, `only in wrong` (`.for(...)`, `.onlyIn("wrong")`) | built in                                                                                             |
| writes an address, a password, a phone number, a number | `type`, `inputMode`, `autoComplete`                                                                 | `takes email`, `takes new password`, `takes phone`, `takes number`, …     | built in                                                                                             |
| counts up and down                                      | `NumberField`, Joy's `Input` with `step`                                                            | button, `field, takes number`, button                                     | [recipe](#a-number-with--and)                                                                        |
| types a code of six digits                              | nothing of their own                                                                                | one `field, takes code`                                                   | [recipe](#a-code-of-six-digits)                                                                      |
| turns something on                                      | `Switch`                                                                                            | `switch` (`toggle` in code)                                               | built in                                                                                             |
| ticks something                                         | `Checkbox`                                                                                          | `tick`                                                                    | built in                                                                                             |
| chooses one of a few                                    | `RadioGroup` and `Radio`, `ToggleButtonGroup`, Joy's `RadioGroup` with `overlay`, "Multiple choice" | `choice, row` or `choice, column`                                         | built in                                                                                             |
| chooses several of a few                                | a group of `Checkbox`, `ToggleButtonGroup`, "Checkboxes"                                            | the same, `several` (`.several`)                                          | built in                                                                                             |
| chooses one out of a list                               | `Select`, `NativeSelect`, `TextField select`, "Dropdown"                                            | `choice`                                                                  | built in                                                                                             |
| types to find one of very many                          | `Autocomplete`                                                                                      | `choice, takes search`                                                    | built in                                                                                             |
| takes several of those, as chips                        | `Autocomplete multiple`, `Select multiple` with `Chip`                                              | `choice, takes search, several`                                           | built in                                                                                             |
| adds one that isn't there yet                           | `Autocomplete freeSolo`                                                                             | one more option: `Add "Robin"`                                            | [recipe](#other--and-adding-an-option)                                                               |
| says how much, from 1 to 10                             | "Linear scale"                                                                                      | `choice, row`, with a word at each end                                    | [recipe](#a-scale-from-1-to-10)                                                                      |
| gives stars                                             | `Rating`, "Rating"                                                                                  | `choice, row`, with ★ and ☆ as its words                                  | [recipe](#stars)                                                                                     |
| pulls a knob                                            | `Slider`                                                                                            | `slider`                                                                  | built in                                                                                             |
| pulls two knobs on one line                             | `Slider` with two values                                                                            | two sliders, or two numbers                                               | we don't want it: the knobs hide each other, and a thumb hits the wrong one                          |
| chooses a day                                           | `DatePicker` in its four kinds, "Date"                                                              | `field, takes date` (or `takes birthday`)                                 | built in                                                                                             |
| chooses a time                                          | `TimePicker`, `DigitalClock`, "Time"                                                                | `field, takes time`                                                       | built in                                                                                             |
| chooses both, or a span of days                         | `DateTimePicker`, `DateRangePicker`                                                                 | two fields in a row                                                       | [recipe](#a-day-and-a-time-or-a-span-of-days)                                                        |
| sees a month the whole time                             | `DateCalendar`                                                                                      | –                                                                         | we don't want it as an input: a calendar is a page with a table of buttons                           |
| chooses a color                                         | nothing of their own                                                                                | `field, takes color`                                                      | built in                                                                                             |
| gives a file or a picture, or drops one                 | a `Button` around an invisible input, "File upload"                                                 | `field, takes files`, `takes picture`                                     | built in                                                                                             |
| answers many questions with the same answers            | "Multiple choice grid", "Checkbox grid"                                                             | a `table` with a `choice, row` in each row                                | [recipe](#a-grid-of-questions-with-the-same-answers)                                                 |
| answers "Other: …"                                      | "Other" in "Multiple choice"                                                                        | one more option, and a field `only in other`                              | [recipe](#other--and-adding-an-option)                                                               |
| sees a unit or a sign in a field                        | `InputAdornment`, Joy's decorators                                                                  | a row that looks like the field                                           | [recipe](#a-sign-or-a-unit-in-a-field)                                                               |
| moves things from one list to another                   | `Transfer List`                                                                                     | `choice, several`                                                         | we don't want it: ticks in one list do the same, also on a phone                                     |
| sees that something is needed                           | a red asterisk                                                                                      | the label says "optional" where something is                              | we don't want it: an asterisk says nothing to whoever doesn't know it, and the mistake says the rest |
| presses                                                 | `Button`, `IconButton`, `ButtonGroup`, `Fab`                                                        | `button`, alone or in a row                                               | built in                                                                                             |
| finds it larger, outlined or in red                     | `variant`, `size`, `color` on each of them                                                          | –                                                                         | we don't want it on an input: a look says that once, for all of them                                 |

Layout and structure words used alongside inputs are `screen`, `scrolls`, `column`, `row`, `wraps`, `table`, `wide`, `high`, `at`, `rest`, `many`, `on`, `disabled`, `example`, `title`, `text`, and `picture`. See [The words of a drawing](drawing.md#fields) for the complete `.takes(...)` list (`"name"`, `"first name"`, `"last name"`, `"user name"`, `"email"`, `"phone"`, `"web address"`, `"password"`, `"new password"`, `"code"`, `"street"`, `"postcode"`, `"city"`, `"region"`, `"country"`, `"company"`, `"job title"`, `"number"`, `"search"`, `"date"`, `"birthday"`, `"time"`, `"color"`, `"files"`, `"picture"`) and their HTML `autocomplete` and schema.org names, and [Code for it](code.md#fields) for every prop each input accepts.

## States of an input

Every input shows its own states in the bones without any look:

- **Empty and filled:** A field shows its placeholder until `value` has text. A closed `choice` shows its placeholder until `value` matches an option `id`; an open `choice` marks the chosen radio or tick; a `slider` shows its line without a knob for `value: null`, and draws the knob once a number is chosen.
- **Disabled and waiting:** Mark an input `.disabled` in the drawing, or pass `onType: null`, `onChoose: null`, `onToggle: null`, or `onFiles: null` from code. A waiting field keeps its words, focus, and cursor so typing resumes as soon as `onType` is a function again.
- **Wrong:** Give any input (`field`, `choice`, `toggle`, `tick`, or `slider`) a mistake text `text("…").for("<Name>").onlyIn("wrong")` and pass `wrong: "…"` (custom sentence) or `wrong: true` (the drawing's sentence). The input gets a thicker error edge, `aria-invalid="true"`, and a screen reader hears the mistake aloud. A page can also lock a shared form part into its mistake state with `.as("wrong")`.
- **Searchable choice:** A `choice.takes("search")` has three popup states—`open` (showing matching options), `empty` (`"Nothing fits"`, or `empty: "…"`), and `on its way` (`options: undefined`, showing `"One moment…"` or `waiting: "…"`). Pass `onSearch: (text, signal) => ...` when a server filters the list.
- **Saving:** How saving stands is one box that you draw as you like with `.onlyIn("saving")`, `.onlyIn("saved")`, and `.onlyIn("waiting")` (or `states({ saving: …, saved: …, waiting: … })`). When one of the three is missing in the drawing, the compiler refuses `edits.is`.

While you develop with [`watch`](code.md#while-you-develop), two form mistakes are reported once per box:

- **An input without a label or a spoken name:** a field, choice, switch, tick, or slider with no `for` label, no spoken words, and a plain name such as `Field 2` or `Choice 2`—or a symbol-only choice option such as `{ id: 3, says: "★" }` without `called: "3 stars"`.
- **An input marked `wrong` with nothing on the page explaining why:** code passes `wrong: "…"` or `wrong: true`, but no `text("…").for("<Name>").onlyIn("wrong")` is visible in the current state (missing from the drawing, empty words with `wrong: true`, or hidden in another state).

## What a page asks for

`inputsOf(tree, page)` from `@fitzzero/quickdraw-ui/bones` reads the drawing alone and summarizes every active input on `page` in plain words:

```ts
import { inputsOf } from "@fitzzero/quickdraw-ui/bones";
import { readText } from "@fitzzero/quickdraw-ui/bones";

const { tree } = readText(`Profile: screen
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address.", for Email, only in wrong
  Size label: text "Shirt size", for Size
  Size: choice "Choose a size"
  Papers label: text "Papers", for Papers
  Papers: field "Add files", takes files
`);
// "E-mail address: email, can be wrong · Shirt size: one out of a list · Papers: files"
const summary = inputsOf(tree, "Profile");
```

[The lab](lab.md#what-one-sees) displays this line above every part or page that has inputs, and [`statesAsText`](lab.md#for-an-agent) prepends `{ says: "asks for", text }` whenever a piece asks for inputs.

## Saving with quickdraw-core

**quickdraw-core keeps what somebody changes until the server has it. quickdraw-ui draws it. Neither knows the other: what core gives for a field has the shape that a box takes.** So an app writes one line for each input, and an app that has only one of the two packages loads nothing of the other.

`editsOf(live, { contract, method })`, from `@fitzzero/quickdraw-core/client/core`, keeps the changes to a contract's rows, for one method that saves them. The row itself comes from where the page has it already (`holdEntity`, `holdCollection`). So there's no second copy of it, and a list of a thousand things needs one `editsOf` and not three thousand.

| `its = edits.of(row)`                                         | What it gives                                          | The box of quickdraw-ui that takes it                        |
| ------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| `its.text("name")`, `its.long("note")`, `its.number("seats")` | `{ value, onType, onEnter, onEscape, onLeave, wrong }` | `field`: words, many lines, a number, a day, a time, a color |
| `its.toggle("isPacked")`                                      | `{ on, onToggle, wrong }`                              | `switch`, `tick`                                             |
| `its.choice("size", SIZES)`                                   | `{ value, options, onChoose, wrong }`                  | `choice`. Without `SIZES`: `slider`                          |
| `its.save`, `its.back`                                        | a press, or `null` when there's nothing to press for   | `button`                                                     |
| `its.is`, and `edits.is` for all rows                         | `"saving"`, `"saved"`, `"waiting"` or `null`           | the state of any box                                         |
| `its.wrong`                                                   | words, or `undefined`                                  | a text: what's wrong with a whole form                       |

**Three inputs that each save by themselves.** That's the whole file of the page:

```ts
import { fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { type EditsIn, editsOf, holdEntity } from "@fitzzero/quickdraw-core/client/core";
import { type User, userContract } from "@project/shared";
import { live } from "./app";
import Drawing from "./drawing";
import { whyOf } from "./why";

const mine = editsOf(live, { contract: userContract, method: "update", why: whyOf });
const SIZES = [
  { id: "s", says: "Small" },
  { id: "m", says: "Medium" },
  { id: "l", says: "Large" },
] as const;

interface State {
  readonly me: User | undefined;
  readonly edits: EditsIn<typeof mine>;
}
export const profile = (id: string): Screen<State> => ({
  start: () => ({ me: undefined, edits: mine.current() }),
  follow: (set) => {
    const row = holdEntity(live, { contract: userContract, id }, ({ data }) =>
      set(() => ({ me: data })),
    );
    const stop = mine.subscribe((edits) => set(() => ({ edits })));
    return () => {
      row.release();
      stop();
    };
  },
  show: ({ me, edits }) => {
    const my = edits.of(me);
    return fill(Drawing, "Profile", {
      Name: my.text("name"),
      Size: my.choice("size", SIZES),
      Sounds: my.toggle("hasSounds"),
      "How it stands": edits.is,
    });
  },
});
```

**A form with a button, for something new:**

```ts
const making = editsOf(live, {
  contract: thingContract,
  method: "create",
  saves: "new",
  why: whyOf,
  onSaved: ({ id }) => go(`/things/${id}`),
});
const blank = () => ({ id: newId(), name: "", seats: 2 });

interface State {
  readonly thing: ReturnType<typeof blank>;
  readonly edits: EditsIn<typeof making>;
}
export const newThing: Screen<State> = {
  start: () => ({ thing: blank(), edits: making.current() }),
  follow: (set) => making.subscribe((edits) => set(() => ({ edits }))),
  show: ({ thing, edits }) => {
    const its = edits.of(thing);
    return fill(Drawing, "New thing", {
      What: its.text("name"),
      Seats: its.number("seats"),
      Failed: its.wrong === undefined ? null : "failed",
      "Why not": its.wrong,
      Save: its.save,
      Cancel: () => go("/things"),
    });
  },
};
```

**The same in each row of a list:**

```ts
export const packing = editsOf(live, { contract: thingContract, method: "update", why: whyOf });

const ThingRow = (thing: Thing, edits: EditsIn<typeof packing>): Fill<typeof Drawing, "Thing"> => {
  const its = edits.of(thing);
  return {
    Packed: { ...its.toggle("isPacked"), says: `${thing.name} is packed` },
    What: its.text("name"),
    Size: its.choice("size", SIZES),
  };
};
export const things = (all: readonly Thing[] | undefined, edits: EditsIn<typeof packing>) =>
  fill(Drawing, "Things", { Thing: each(all, ThingRow, edits) });
```

**What each input does without a word from the app:**

- **Enter and leaving save a field, and Escape takes back what isn't saved yet.** A switch and a choice save at once. A text of many lines saves after a pause of a second, and Enter is a new line there.
- **One sees the new value at once, everywhere on the page.** When the server says no, a text stays as it was typed, with the server's sentence at its field until the next letter. A switch and a choice go back, with the sentence, until the next press.
- **While somebody types, nobody else changes what they see there.** Without a line, everything waits and goes as soon as the line is back.
- **The sentences stand once, in the contract's schema:** `z.string().min(1, "Give it a name")`. The server sends them along with the field that they're about.
- **The compiler knows the fields.** `its.text("isPacked")`, a field that the method doesn't take, and an option that the contract doesn't know are red. Where the method also takes `null`, the compiler asks for one more word: with `its.text("email", null)`, an emptied field is `null`.
- **Nothing that a server sends can pass for an input.** The drawing says what a box is, and functions make it usable, which no JSON has. A value, a sentence and the words of an option are only ever text, and never HTML.

**Each field by itself is the default.** Nobody forgets "Save", a mistake is about one field and stands right there, and two people who change two fields of a thing don't overwrite each other. A button is for three cases, and then the app says so: the thing isn't there yet (`saves: "new"`), values only mean something together, such as a span of days (`saves: "together"`), or a change does more than change a value, such as sending a mail.

## Recipes

Each recipe needs zero new drawing words and works in `"Try"` on the lab's `Every input` page.

### A scale from 1 to 10

Use an open `choice.row.wraps` with a word at each end in a `row` beneath it:

```ts
const ScaleForm = drawing({
  Survey: screen({
    "Scale label": text("How likely are you to come back?").for("Scale"),
    Scale: choice("1", "2", "3", "4", "5", "6", "7", "8", "9", "10").row.wraps,
    Ends: row({
      Low: text("Not at all").rest,
      High: text("For certain"),
    }),
  }),
});
const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const showScale = (score: number | null, onChoose: (next: number) => void) =>
  fill(ScaleForm, "Survey", { Scale: { value: score, options: SCALE, onChoose } });
```

### Stars

Use the same `choice.row`, and pass `"★"` / `"☆"` as `says` with `"1 star"`, `"2 stars"`, … as `called` so screen readers announce the rating instead of a bare symbol:

```ts
import type { Option } from "@fitzzero/quickdraw-ui/draw";

const RatingForm = drawing({
  Review: screen({
    "Stars label": text("How was your stay?").for("Stars"),
    Stars: choice("★", "★", "★", "☆", "☆").row,
  }),
});
const starsOf = (count: number | null): readonly Option[] =>
  [1, 2, 3, 4, 5].map((id) => ({
    id,
    says: id <= (count ?? 0) ? "★" : "☆",
    called: id === 1 ? "1 star" : `${id} stars`,
  }));
const showStars = (stars: number | null, onChoose: (next: number) => void) =>
  fill(RatingForm, "Review", { Stars: { value: stars, options: starsOf(stars), onChoose } });
```

### A number with `−` and `+`

Put a `"−"` button, a `field.takes("number").rest`, and a `"+"` button in a `row`. Name the buttons `"One less"` and `"One more"` so screen readers hear what they do:

```ts
const GuestsForm = drawing({
  Booking: screen({
    "Guests label": text("Guests").for("Guests"),
    Stepper: row({
      "One less": button("−"),
      Guests: field("2").takes("number").rest,
      "One more": button("+"),
    }),
  }),
});
const showGuests = (guests: number, setGuests: (next: number) => void) =>
  fill(GuestsForm, "Booking", {
    "One less": guests <= 1 ? null : () => setGuests(guests - 1),
    Guests: { value: String(guests), onType: (raw) => setGuests(Number(raw) || 0) },
    "One more": guests >= 8 ? null : () => setGuests(guests + 1),
  });
```

### A code of six digits

Draw **one** `field.takes("code")`—never six separate boxes, which break pasting, OS autofill, and moving back with Backspace. Give the box wide letter spacing (`track`) in your look:

```ts
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";

const CodeForm = drawing({
  Verify: screen({
    "Code label": text("Six-digit code").for("Code"),
    Code: field("000000").takes("code").wide(140),
  }),
});
const codeLook = dress(CodeForm, {
  ...asLook(bones),
  boxes: { Code: { words: { track: 6 } } },
});
```

### A day and a time, or a span of days

Put two labelled `column.rest` fields side by side in a `row`:

```ts
const StayForm = drawing({
  Stay: screen({
    Dates: row({
      "From box": column.rest({
        "From label": text("From").for("From"),
        From: field("Choose a day").takes("date"),
      }),
      "To box": column.rest({
        "To label": text("To").for("To"),
        To: field("Choose a day").takes("date"),
      }),
    }),
    "To mistake": text("That's before you arrive.").for("To").onlyIn("wrong"),
  }),
});
const showStay = (
  from: string,
  to: string,
  setFrom: (d: string) => void,
  setTo: (d: string) => void,
) =>
  fill(StayForm, "Stay", {
    From: { value: from, onType: setFrom },
    To: { value: to, onType: setTo, least: from || undefined, wrong: to !== "" && to < from },
  });
```

A day and a time use the exact same two-column `row` with `takes("date")` and `takes("time")`.

### A grid of questions with the same answers

Use a `table` with a `choice.row` (or `choice.row.several`) in each row, and bind each question text with `.for("Answer")`:

```ts
const GridForm = drawing({
  Feedback: screen({
    Grid: table({
      Head: row({ Question: text("Question").rest, Rating: text("Rating") }),
      Item: row.many({
        What: text("The cabin").example.rest.for("Answer"),
        Answer: choice("Poor", "Fair", "Good").row,
      }),
    }),
  }),
});
interface Topic {
  readonly id: string;
  readonly label: string;
  readonly answer: string | null;
}
const RATINGS = ["Poor", "Fair", "Good"] as const;
const showGrid = (topics: readonly Topic[], pick: (id: string, next: string) => void) =>
  fill(GridForm, "Feedback", {
    Item: each(topics, (topic) => ({
      What: topic.label,
      Answer: {
        value: topic.answer,
        options: RATINGS,
        onChoose: (next: string) => pick(topic.id, next),
      },
    })),
  });
```

### "Other: …" and adding an option

Add `"Other"` as one more option in the `choice`, and show a sibling field `.onlyIn("other")` when `"Other"` is picked:

```ts
const HeardForm = drawing({
  Survey: screen({
    Heard: column({
      "Heard label": text("How did you hear about us?").for("Source"),
      Source: choice("A friend", "A harbour", "Other").column,
      "Other source": field("Where?").onlyIn("other"),
    }),
  }),
});
const SOURCES = ["A friend", "A harbour", "Other"] as const;
const showHeard = (
  source: string | null,
  other: string,
  setSource: (next: string) => void,
  setOther: (next: string) => void,
) =>
  fill(HeardForm, "Survey", {
    Heard: source === "Other" ? "other" : null,
    Source: { value: source, options: SOURCES, onChoose: setSource },
    "Other source": { value: other, onType: setOther },
  });
```

For a searchable choice where somebody can add a value that is not on the list yet, append a synthetic option when their query has no exact match—such as `{ id: "add:Robin", says: 'Add "Robin"' }`—and handle that `id` in `onChoose`.

### A sign or a unit in a field

Draw a named `row` holding the unit `text("€")` and a `field.takes("number").rest`, then dress the `row` like your fields and strip the inner field's own fill, line, and padding in the look:

```ts
import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";

const BudgetForm = drawing({
  Price: screen({
    "Budget label": text("Nightly budget").for("Budget"),
    "Budget field": row({
      Currency: text("€"),
      Budget: field("40").takes("number").rest,
    }),
  }),
});
const baseLook = asLook(bones);
const budgetLook = dress(BudgetForm, {
  ...baseLook,
  boxes: {
    "Budget field": { ...baseLook.kinds.field },
    Budget: { fill: 0, line: 0, pad: 0 },
  },
});
```

### Cards to choose from, with a picture and a price

Use `button.column.on.many` inside a `row.wraps` and set `on: card.id === chosenId` from code:

```ts
const BerthForm = drawing({
  Pick: screen({
    Berths: row.wraps({
      Berth: button.column.wide(140).rest.on.many({
        Photo: picture.high(72),
        Name: text("Inner harbour").example,
        Price: text("€40 / night").example,
      }),
    }),
  }),
});
interface BerthCard {
  readonly id: string;
  readonly name: string;
  readonly price: string;
  readonly photo: string;
}
const showBerths = (cards: readonly BerthCard[], chosen: string, pick: (id: string) => void) =>
  fill(BerthForm, "Pick", {
    Berth: each(cards, (card) => ({
      says: card.name,
      on: card.id === chosen,
      onPress: () => pick(card.id),
      Photo: { src: card.photo, says: "" },
      Name: card.name,
      Price: card.price,
    })),
  });
```

### Optional input

Write `"optional"` in the label instead of putting a red asterisk on every required input—an asterisk means nothing to someone who does not already know the convention, and the mistake text explains what is missing when required fields are empty:

```ts
const OptionalForm = drawing({
  Contact: screen({
    "Phone label": text("Phone number, optional").for("Phone"),
    Phone: field("+45 12 34 56 78").takes("phone"),
  }),
});
```
