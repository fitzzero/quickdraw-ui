// What an agent gets with its first drawing: the short text and the small changes on one page.
// docs/short-text.md shows the same two lists, and a test holds them together.

const WORDS = `One line is one box.
 1 box       Name: fact, fact. The name comes first, then the facts in any order
 2 inside    lines indented below a box are inside it. In an address a dot says so: Home.Sidebar
 3 screen    Home: screen, 1280 x 800
 4 row       what is inside goes from left to right. Without it, from top to bottom.
             A box called Row or Column only puts others in order and shows nothing itself.
             One called Main is what the page is about, without its menu and bar
             row, wraps: whatever doesn't fit beside the others begins the next line, such as cards or tags
 5 kind      title, text, picture, button, link, field, choice, switch, tick, slider, 3D model,
             service, database, files, queue, job, external.
             on: a switch or tick that is on, or the button or link of the page one is on, such as a tab.
             disabled: a button, link, field, choice, switch, tick or slider that is there but can't be used
             choice: one out of a list, which the app gives. Size: choice "Choose a size".
             With takes search, one types to filter a long list: Who: choice "A name", takes search (and with several, chips: Guests: choice "Names", takes search, several).
             With row or column, all of them lie open on the page: Size: choice "S", "M", "L", row.
             With several, one can take any number of them: Extras: choice "Bag", "Tag", several
             tick: a small box to check, such as Packed: tick "Packed", on
             slider: one pulls a knob along a line, for a number such as how loud: Loud: slider. It shows no words.
             So a text in the line before says what it's for: Loud label: text "Loudness", for Loud
             table: all rows in it line up, column by column. The first row that isn't many is its head.
             A column is as wide as its head says (60 wide, or rest), or else as its widest words
 6 words     Save: button "Save changes" is what the screen says. "Save": button has it as its name too.
             Links, fields, choices, switches and ticks say something as well: "Mute": switch.
             example: whatever only the app knows, such as a name, a number or a time. Who: text "Ada", example.
             Count: text "12 people", example. In a list each row says its own. Without \`example\`, all of them say "Ada"
             A long text gets as many lines as it needs. Title: text "Ada", 1 line stays in one line and ends in "…",
             and with up to 3 lines, it does that after the third
 7 size      280 wide, 64 high, 12 thick (a solid slab). Without a size a box is as big as what is inside,
             and across it fills the box around it. But in a row, a button, link, field, choice, switch, tick or
             slider keeps its own height, in the middle, and so does a picture or 3D model with a height.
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
             A menu opens at its button: Menu: over Home, below More, right. Then their right edges are in line.
             That can be a button in a part that Home shows, too: below Bar.More
             placed: only code knows where, such as the name of a line in a chart. Until then it isn't there
13 same as   same as Home.Sidebar: the same part once more. A box at the top that is no screen is a part for all pages.
             same as Sidebar, as signed out: here it always shows that part in its state "signed out", with all that is in it.
             In two states at once: as signed out, as empty. And as usual takes that back
14 arrow     at the end of the drawing, one a line, from box to box: Save -> Confirm: opens.
             What stands behind the colon is free.
             Buttons in one box whose arrows lead to boxes in different states of another are tabs:
             Mine -> My name: shows, where My name is only in mine.
             unfolds opens and closes a box in its place: Question -> Answer: unfolds, where Answer is only in open
15 field     a text that says "for Email" belongs to the field Email. Before it, it's the field's label. After it,
             it's a hint, or what is wrong with it: Mistake: text "That's no address", for Email, only in wrong.
             Such a text can be for a choice, a slider or a switch, too.
             takes email: what somebody types there. Also: password, new password, code, name, phone, number, web address,
             search, and the parts of an address: street, postcode, city, region, country. "Email": field, takes email.
             A phone shows the right keys for it, and the browser can fill it in.
             takes date, birthday, time or color: a press opens the calendar, the clock or the palette of the device
             takes picture: somebody chooses one of theirs, takes a photo with a phone, or drops one there. Photo: field,
             takes picture. And takes files is the same for files of any kind, one or several
A name has no . : , or quotes in it and is used once among neighbors. Where it fits two boxes, use the address.
If one of the two is inside the other, the name alone means the outer one.
In an arrow and in an address a name stands without quotes.
`;

const CHANGES = `add Toolbar.Print: button "Print", after Save     or: first, last, before Save. Without it: last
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
move Confirm: to the top level                    out of the box it's in. There, it's a part for all pages
add Panel.Confirm: same as Confirm                so its old place still shows it
add Save -> Confirm: closes                       if it's there already, it says this now
`;

/** The short text and the small changes on one page, for an agent that hasn't seen them before. */
export const PAGE = `${WORDS}
To change a drawing, send small changes, one a line:

${CHANGES}`;
