# The language of a drawing

One drawing, two notations. **Typed code** is what a repository keeps, because the compiler refuses a wrong word. Its words live in `src/draw`, and `drawings/one-chat.ts` is what the models read, but for the import and two boxes: "My message" shows its text now, and a member's row is as high as a finger needs. **The short text** is for the board and for talking. Both say the same fifteen things and nothing else: no conditions, no loops, no expressions.

The drawing says what is there. Code decides which state shows, how many of a list there are, and what an arrow really does.

## The fifteen

|                        | The short text                                                 | Typed code                                                                                    |
| ---------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1 box                  | `Name: fact, fact`                                             | `Name: box.fact.fact`                                                                         |
| 2 inside               | indented below it. In an address a dot says so: `Home.Sidebar` | in the brackets of the box around it: `column({ … })`                                         |
| 3 screen               | `Home: screen, 1280 x 800`                                     | `Home: screen.wide(1280).high(800)({ … })`                                                    |
| 4 side by side         | `row`. Without it, from top to bottom                          | `row({ … })` or `column({ … })`, also `service.column({ … })`. Only a screen may leave it out |
| 5 kind                 | `Save: button`, `Mute: switch, on`, `Send: button, disabled`   | `Save: button`, `Mute: toggle.on`, `Send: button.disabled`                                    |
| 6 words                | `Save: button "Save changes"`, `Who: text "Ada", example`      | `Save: button("Save changes")`, `Who: text("Ada").example`                                    |
| 7 size                 | `280 wide`, `64 high`, `12 thick`, `rest`, `up to 5 lines`     | `.wide(280)`, `.high(64)`, `.thick(12)`, `.rest`, `.linesUpTo(5)`                             |
| 8 many                 | `many`                                                         | `.many`                                                                                       |
| 9 state                | `only in empty`                                                | `.onlyIn("empty")`, or `.states({ empty: { … } })` when all inside have one                   |
| 10 scrolls             | `scrolls`, `scrolls from the end`                              | `.scrolls`, `.scrollsFromTheEnd`                                                              |
| 11 over                | `over Home`                                                    | `.over("Home")`                                                                               |
| 12 place               | `top middle`, `400 behind Home`, `turned 30 left`, `below Me`  | `.at("top middle")`, `.behind("Home", 400)`, `.turned(30, "left")`, `.below("Me")`            |
| 13 the same part again | `same as Home.Sidebar`                                         | `same("Home.Sidebar")`                                                                        |
| 14 arrow               | at the end: `Save -> Confirm: opens`                           | at the box it starts from: `.to("Confirm", "opens")`                                          |
| 15 step                | `step "The phone first": show Phone, look at Phone`            | It belongs to presentations, and this test hasn't asked about it                              |

A kind is one of title, text, picture, button, link, field, switch and 3D model on a screen, and one of service, database, files, queue, job and external in a back end. In typed code a switch is a `toggle` and a 3D model a `model`, because `switch` is taken and a name can't start with a number.

Words can be an example, such as "Ada" for a name in a list. One sees them where somebody draws, and on a page without code. In a page that runs nobody ever does, because code has to give the real ones, exactly as for a box without any words. That goes with whatever shows words: a title, a text, a button, a link, a field or a switch.

A field is one line high. `6 lines` makes it always six lines high, and with `up to 5 lines` it's one line high at first and grows while somebody writes. In typed code that's `.lines(6)` and `.linesUpTo(5)`. A field that is drawn higher than one line, or takes the rest of a column, is for many lines as well, and needs no word for it.

From one box to another there is one arrow, because two couldn't be told apart. And on each side a box stands beside one other box, so `right of` is said once, like every other fact.

A place is `middle`, one of the sides `left`, `right`, `top` and `bottom`, one of the four corners such as `top left`, or the middle of a side: `top middle`, `bottom middle`, `left middle` and `right middle`. `middle` alone means both directions.

What lies on top can also stand at another box, as a menu does at its button. `Menu: over Home, below More` stands right below "More", as far away as the look says, and `20 below More` as far as that. Their left edges are in line. With `right` or `middle` it's their right edges or their middles, and beside a button, with `right of` or `left of`, it's `top`, `middle` or `bottom`. Where there's no room, it goes to the other side of its button, and it never leaves the page. It goes along when somebody scrolls. While nobody sees the button, nobody sees the menu.

A box called `Row` or `Column`, also with a number behind it, only puts others in order and shows nothing itself. A board makes one when somebody draws beside a box. With any other name or with a kind it's a box like all others, and so is one of many. One called `Main` is what the page is about, without its menu and bar.

## The short text on one page

```
One line is one box.
 1 box       Name: fact, fact. The name comes first, then the facts in any order
 2 inside    lines indented below a box are inside it. In an address a dot says so: Home.Sidebar
 3 screen    Home: screen, 1280 x 800
 4 row       what is inside goes from left to right. Without it, from top to bottom.
             A box called Row or Column only puts others in order and shows nothing itself.
             One called Main is what the page is about, without its menu and bar
 5 kind      title, text, picture, button, link, field, switch, 3D model,
             service, database, files, queue, job, external.
             on: a switch that is on, or the button or link of the page one is on, such as a tab.
             disabled: a button, link, field or switch that is there but can't be used
 6 words     Save: button "Save changes" is what the screen says. "Save": button has it as its name too.
             Links, fields and switches say something as well: "Mute": switch.
             example: whatever only the app knows, such as a name, a number or a time. Who: text "Ada", example.
             Count: text "12 people", example. In a list each row says its own. Without `example`, all of them say "Ada"
 7 size      280 wide, 64 high, 12 thick (a solid slab). Without a size a box is as big as what is inside,
             and across it fills the box around it. But in a row, a button, link, field or switch
             keeps its own height, in the middle, and so does a picture or 3D model with a height.
             rest: all the room the others leave
             a field is one line high. 4 lines: always so high. up to 5 lines: one line at first, and it grows
 8 many      one is drawn, any number can be there
 9 state     only in empty: there only in the state "empty" of the box around it
10 scrolls   it can hold more than fits, and opens at its first entry.
             scrolls from the end: it opens at its last one, such as the newest message of a chat
11 over      over Home: lies on Home and takes no room. It covers all of it, unless it has a size or a place
12 place     middle, left, right, top, bottom, top left, top middle, bottom middle, left middle, right middle:
             it sits there, only as big as what is inside. turned 30 left. 400 behind Home, in front of Home,
             right of Home, left of Home, above Home, below Home.
             A menu opens at its button: Menu: over Home, below More, right. Then their right edges are in line
13 same as   same as Home.Sidebar: the same part once more
14 arrow     at the end, one a line. Save -> Confirm: opens. What stands behind the colon is free
A name has no . : , or quotes in it and is used once among neighbors. Where it fits two boxes, use the address.
If one of the two is inside the other, the name alone means the outer one.
In an arrow and in an address a name stands without quotes.
```

## Small changes

Agents send these in place of a whole text. They are orders to a tool, and never stand in a drawing.

```
add Toolbar.Print: button "Print", after Save     or: first, last, before Save. Without it: last
set Toolbar.Save: 120 wide, not many              changes only what it names. "not" takes a fact away
move Stats: into Header, first                    or: after Save. Two neighbors swap places that way
rename Explorer: Files                            everything that points to it follows
remove Stats                                      with everything inside
add Save -> Confirm: opens
remove Save -> Confirm
add Shop.Totals: row                              with everything that is indented below it
  Sum: text "Sum", rest
  Amount: text "$12"
add Print: button, after Question                 a neighbor says where, so it needs no address
move Confirm: to the top level                    out of the box it's in
add Save -> Confirm: closes                       if it's there already, it says this now
```

**They're read kindly.** `box` for a plain box, a comma in place of the first colon, `64px high`, `at bottom`, quotes around a name and a list with numbers all do no harm. What nobody understands is left out, and the answer names it: ``line 3: I don't know `red`, so it's left out``. An address that fits no box, or two, is never guessed.

**`change` in `src/bones` does them,** and says for each one what it did and what takes it back. A board sends the same changes as data.

## Why these words

- **Marks won against Blocks,** the other wording, with all of its words. Only one choice was clear: states. In Blocks they have a line of their own, `state empty`, and Claude's small model took it for a box. The other three models read both wordings equally well. So apart from states, the words of Blocks would do as well.
- **`row` and `column` in typed code** came out of the first round. Nothing said that a plain box stacks its insides, and in back ends Claude's models mostly put them side by side. Gemini's never needed the word. Now nobody has to guess. The short text shows it by its lines.
- **`example` is a word like `on`,** because it comes and goes without touching the words. Said as `example "Ada"`, it read a bit worse, and models drew less with `such as "Ada"`.
- **`6 lines` and `up to 5 lines`** were read right at first sight by a small model, and written right as well. They're one fact, so a field never says both.
- **A menu has a line on the page, with an example.** Without it, Claude's small model wrote `Menu: below More` and forgot that it lies `over Home`: right in 1 of 20 answers, and with the line in 46 of 50.
- **Both read equally well.** The short text is the shortest, and typed code takes a quarter more tokens. HTML takes twice as many, and JSON four times.

## What a reader needs to be told

Nothing. No kind of question needs the page: with it 99.8% of the answers are right, and without it 99.6%. But an agent that writes should get it with its first drawing.

**Where a small model still slips:** Claude's did now and then, and Gemini's never. When it added a box in the short text, it sometimes forgot to say `row`. When two boxes had the same name, it named the screen instead of the box around. And a whole text that it gave back once lost everything it hadn't changed. That's what the small changes are for.

[RESULTS.md](RESULTS.md) has the numbers.
