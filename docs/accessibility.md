# Whoever can't see the page

What one sees is a picture, but real HTML lies on top of it. The keyboard, a screen reader and the search of the browser only know that HTML. So most of what they need is there by itself, and the rest is on this page.

## What comes by itself

- **Each box is the element that it looks like.** A `button` is a button, a `link` is a link, a `field` is a field, a closed `choice` is the browser's own list to choose from, an open `choice` is a group of radio buttons or checkboxes, a `toggle` is a switch, a `tick` is a checkbox, and whatever is `.many` is a list with its entries. Two or more buttons in one box whose arrows lead to different states of another become [tabs](parts.md#tabs) with their panel, and a button whose arrow says `"unfolds"` says whether its part is open. A plain box called [`Main`, `Nav`, `Header` or `Footer`](drawing.md#names-and-addresses) is that part of the page.
- **The first title on a page is its main one,** and all others come below it.
- **Everything works with the keyboard.** Tab goes from one thing to the next. A row of [tabs](parts.md#tabs) is one stop for Tab, and the arrow keys, Home and End switch tabs at once (and scroll the chosen tab into sight when the row scrolls). An open single choice is one stop for Tab, and the arrow keys choose among its answers. A list with rows that one can press is only one stop: in there, the arrow keys go from row to row, and Home and End to the first one and the last one.
- **A dialog takes the focus and gives it back,** and a menu does so for whoever opens it with the keyboard. With an `onClose`, Escape closes both, and a button says whether its menu is open.
- **The focus is always somewhere:** on the title of [the next page](pages.md#from-one-page-to-the-next-and-back), and [where one goes on](code.md#where-the-focus-goes) when something goes away.
- **A note on top of the page is read out once,** such as "Saved" or "Reconnecting…". It comes when whatever is said right now is over. That's for a box [that lies on top](drawing.md#what-lies-on-top) and only says something, with one or two buttons at most. A button that carries `onRead` (such as one that says "Copied" for a moment) is read out once as well, and stays quiet when `onRead` goes away. A dialog and a menu take the focus instead.
- **So is what others write in a chat,** which is a list that [scrolls from the end](drawing.md#lists-states-and-what-scrolls). Nobody hears their own message, older ones that come in above, or a chat that has just been loaded. One that somebody is still writing comes as soon as it's quiet for half a second, and then what is added to it.
- **What is wrong with a field or a choice is read out when it comes,** with the name of the field before it: "E-mail address. That's no address." Whoever is in that field only hears the sentence. Whoever comes back to the field hears it again, after its name, and also that something is wrong there.
- **A press on [a label](drawing.md#fields) goes into its field,** or turns its switch or tick. At a closed choice, it only brings the focus there, and opens nothing: so does every browser. At an open choice, it names the group without choosing the first answer by mistake.
- **[A day, a time and a color](drawing.md#a-day-a-time-and-a-color) are the browser's own fields for that.** So whoever listens hears each part of a date with its name. One types it, or changes it with the arrow keys, and Space opens the calendar. For as long as nothing is chosen, one also hears the hint.
- **[A slider](drawing.md#sliders) is the browser's own as well.** So whoever listens hears its number with each step. The arrow keys, Page Up, Page Down, Home and End move the knob, and so does the swipe up or down that a screen reader on a phone has for that. Without a number from code, one hears none.
- **[A field for files or a picture](drawing.md#files-and-pictures) needs no mouse.** For a browser, it's a button that opens a window with somebody's files, and Enter and Space do that as well. One hears its label or its words, and then its hint. Dropping something there is only one more way.
- **Words that [stand out in a text](code.md#words-that-stand-out)** are heard like those around them, in one go, and so are the ones in a note or in a chat.
- **A link in a text** is one for whoever listens, and a stop for Tab with a ring of its own. In a row that one can press, the row is no button any more then, or nobody would find the link in it.
- **[A table](drawing.md#tables) is a table,** with its rows, its heads and its cells. A long one says how many rows it has, and which one each of them is. The head of a column says which way the rows are sorted, and the row that somebody has chosen says that it's the current one, as in every list. In a table whose rows one can press, the arrow keys go from row to row, as in a list. When nothing in it can be used and it's wider than its place, it's a stop for Tab itself, and the arrow keys scroll it.
- **What code draws by itself is there as well:** [a chart](charts.md) is a table, [a scene](scenes.md) is a list of buttons, and the names in both are boxes like any other.
- **What somebody has set on their device counts:** less motion, by day or by night, [larger letters, and colors of their own](#larger-letters-other-colors-another-language).

## Which name one hears

| What it is                                             | What it's called                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| A field or a choice with [a label](drawing.md#fields)  | Like that label. Then come its hint, and what is wrong with it                                                            |
| A switch with a label                                  | Like that label, and then its own words, if it has any                                                                    |
| Any other field, choice or switch, a button and a link | Its words, from the drawing or from `says`. When that is only a sign such as ☰, or nothing at all, like its box          |
| A slider                                               | Like its label. Without one, as `says` says, or else like its box: `Loud: slider` is "Loud"                               |
| The same sign in each row of a list                    | What code says for each: `More: { onPress: open, called: "Options for Passport" }`. Nobody sees that                      |
| A picture                                              | What `says` says. With `""`, or right beside the same words, nobody hears of it. Without anything from code, like its box |
| A text that is only a sign, such as 🏆                 | Nobody hears of one that stands in the drawing. One that code gives can be a message, so that's read out                  |
| A list                                                 | Like its box, such as "Dish". With `{ ...each(dishes, DishRow), says: "Dishes" }`, code gives it a better name            |
| A table                                                | Like its box                                                                                                              |
| A dialog                                               | Like the first title in it. Without one, like its box                                                                     |
| A box that scrolls                                     | Like its box                                                                                                              |

So give your boxes names that anybody can hear: `"Open menu": button("☰")`. "Button 2" or "Column" says nothing about what it's for, and [`watch`](code.md#while-you-develop) tells you where somebody would hear that of a button.

## What you say yourself

**Nothing else that appears is read out by itself,** such as that a list couldn't come. For that, the HTML of the app has one more element, beside the one that `play` gets. It's there from the beginning, and nobody sees it:

```html
<div id="news" role="status" style="position: fixed; clip-path: inset(50%)"></div>
```

Whatever code writes in there gets read out:

```ts
const news = document.getElementById("news") as HTMLElement;
news.textContent = "The dishes couldn't come.";
```

- **`<html lang="en">` says how to read the words,** and `document.title` on which page one is.
- **A look can make words hard to read.** [garden/README.md](../garden/README.md#what-every-look-has-to-hold) has what each look of ours has to hold.
- **A few things are missing so far:** [What it can't do yet](../README.md#what-it-cant-do-yet).

## Larger letters, other colors, another language

An app does nothing for any of these.

- **All letters count from the size that somebody has set,** in their browser or on their iPhone, also when they do it while the page is open. Usually that's 16 pixels, and all sizes of a look are meant for that. A box grows with its words then, also where the drawing says how high it is, and a row in which they have no room goes on in the next line. A page that gets too high scrolls as a whole, also when there's a list in it that scrolls by itself: that one always keeps room for some of its rows. A picture stays as large as it is. So nothing is cut off, at twice the size and in all looks of ours. Making the whole page larger, with Ctrl and +, works as everywhere.
- **Only in a list of more than 1,000 rows, all of them stay equally high.** They get as much higher as the letters are larger, and a row cuts off what still has no room in it.
- **On Android, Chrome only says so to a page that asks for it,** with one line in its HTML: `<meta name="text-scale" content="scale" />`.
- **In colors of somebody's own,** as with a contrast theme, the browser draws the page. There's an edge around each button, field and box on top, and around each bit of code in a text. A link in a text has its line, and the color that all links have there. And one sees what is chosen and what nobody can use. A color that somebody has chosen stays the one that it is. A chart and a scene keep the colors of the look, for the day or for the night, whichever goes with theirs.
- **Somebody can have the page translated,** or read aloud by an extension that marks each word. From then on, the browser draws it, with whatever stands there. Bold words stay bold, and [a bit of code](code.md#words-that-stand-out) isn't translated at all. What code changes after that still comes in. And a note or a message gets read out as one sees it.
