# The language of a drawing

One drawing, two notations. **Typed code** is what a repository keeps, because the compiler refuses a wrong word. **The short text** is for the board and for talking. Both say the same fifteen things and nothing else: no conditions, no loops, no expressions.

The drawing says what is there. Code decides which state shows, how many of a list there are, and what an arrow really does.

## The fifteen

|                        | The short text                                                 | Typed code                                                                                    |
| ---------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1 box                  | `Name: fact, fact`                                             | `Name: box.fact.fact`                                                                         |
| 2 inside               | indented below it. In an address a dot says so: `Home.Sidebar` | in the brackets of the box around it: `column({ … })`                                         |
| 3 screen               | `Home: screen, 1280 x 800`                                     | `Home: screen.wide(1280).high(800)({ … })`                                                    |
| 4 side by side         | `row`. Without it, from top to bottom                          | `row({ … })` or `column({ … })`, also `service.column({ … })`. Only a screen may leave it out |
| 5 kind                 | `Save: button`                                                 | `Save: button`                                                                                |
| 6 words                | `Save: button "Save changes"`                                  | `Save: button("Save changes")`                                                                |
| 7 size                 | `280 wide`, `64 high`, `12 thick`, `rest`                      | `.wide(280)`, `.high(64)`, `.thick(12)`, `.rest`                                              |
| 8 many                 | `many`                                                         | `.many`                                                                                       |
| 9 state                | `only in empty`                                                | `.onlyIn("empty")`, or `.states({ empty: { … } })` when all inside have one                   |
| 10 scrolls             | `scrolls`                                                      | `.scrolls`                                                                                    |
| 11 over                | `over Home`                                                    | `.over("Home")`                                                                               |
| 12 place               | `middle`, `400 behind Home`, `turned 30 left`                  | `.at("middle")`, `.behind("Home", 400)`, `.turned(30, "left")`                                |
| 13 the same part again | `same as Home.Sidebar`                                         | `same("Home.Sidebar")`                                                                        |
| 14 arrow               | at the end: `Save -> Confirm: opens`                           | at the box it starts from: `.to("Confirm", "opens")`                                          |
| 15 step                | `step "The phone first": show Phone, look at Phone`            | It belongs to presentations, and this test hasn't asked about it                              |

A kind is one of title, text, picture, button, link, field, switch and 3D model on a screen, and one of service, database, files, queue, job and external in a back end. In typed code a switch is a `toggle` and a 3D model a `model`, because `switch` is taken and a name can't start with a number.

## The short text on one page

```
One line is one box.
 1 box       Name: fact, fact. The name comes first, then the facts in any order
 2 inside    lines indented below a box are inside it. In an address a dot says so: Home.Sidebar
 3 screen    Home: screen, 1280 x 800
 4 row       what is inside goes from left to right. Without it, from top to bottom
 5 kind      title, text, picture, button, link, field, switch, 3D model,
             service, database, files, queue, job, external
 6 words     Save: button "Save changes" is what the screen says. "Save": button has it as its name too
 7 size      280 wide, 64 high, 12 thick (a solid slab). Without a size a box is as big as what is inside,
             and across it fills the box around it. rest: all the room the others leave
 8 many      one is drawn, any number can be there
 9 state     only in empty: there only in the state "empty" of the box around it
10 scrolls   it can hold more than fits
11 over      over Home: lies on Home and takes no room. It covers all of it, unless it has a size or a place
12 place     middle, left, right, top, bottom, top left: it sits there, only as big as what is inside.
             turned 30 left. 400 behind Home, in front of Home, right of Home, left of Home, above Home,
             below Home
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
```

## Why these words

- **Marks won against Blocks,** the other wording, with all of its words. Only one choice was clear: states. In Blocks they have a line of their own, `state empty`, and small models took it for a box. In every other choice the two were at most 1.3 of 24 to 124 answers apart, so those words would do as well.
- **`row` and `column` in typed code** came out of the first round. Nothing said that a plain box stacks its insides, and readers of back ends guessed wrong nine times out of ten. The short text shows it by its lines, and needs no word.
- **Both read equally well.** The short text is the shortest, and typed code takes a quarter more tokens. HTML takes twice as many, and JSON four times.

## What a reader needs to be told

Nothing, so far: no kind of question needs the page. It helps a little, and an agent that writes should get it with its first drawing.

**Where small models still slip:** when they add a box in the short text, they sometimes forget to say `row`. When two boxes have the same name, they name the screen instead of the box around. And a whole text that they give back can lose everything they didn't change. That's what the small changes are for.

[RESULTS.md](RESULTS.md) has the numbers.
