# Drawing by hand

`bun run dev` opens a board at http://localhost:3061/board/, for a mouse or for fingers. The browser keeps what you draw. With `?new` it begins empty, and with `?demo` it has a drawing with arrows, lists, states and parts used again.

<img src="pictures/board.webp" width="830" alt="A page of a chat on a board, with arrows that lead to others. Its list is selected, and everything about it stands at the left: what it is, its states, its size and its place. The tools are at the top, and a small die is at the lower right." />

## Begin

Choose the page (`P`) and pull one. Then boxes (`B`), words (`T`) and buttons (`U`) in it: a click puts one there, and a pull makes it as large as that. Before you press, the page shows where it goes. With the tool for a box, a line right across another one cuts it in two.

The tools stand at the top, and on a phone near the thumb. After one thing it's "Select" (`V`) again, which takes whatever is there, and a second press on a tool keeps it. Hold Space to move the board. `?` lists all keys.

## It snaps

Whatever you pull snaps into place: a page to the dots, to the lines of the pages beside it and to the distance that others have from each other, and a box to the size of its neighbors. A thin line says why, and Alt lets go of all of it.

## What a box is

Whatever you select has all of it at the left: what it is, what it says and whether that's only an example, how large it is and where it stands, and a remark for whoever builds it. `E` closes that and opens it again, `F2` goes into the name, and a right click asks what you can do with a box.

- **"States" draws what a box looks like when it's empty, loading or refused.** The small words at its corner switch between them. Until you press one, you see the first that has something in it, such as the rows of a list, and no errors. Which one you look at is only in your own window, and no server hears of it. When somebody else, or an agent, draws in a state that you don't see, its word lights up for a moment.
- **"Many" says that it can be there any number of times.**
- **"Lines" is for a field:** a number says how many lines high it is. With "Up to", it has one line at first, and grows up to so many while somebody writes.
- **A selected row or column shows how it works:** a plain line beside a box that is as large as its content, a number beside one that has one, and a spring beside whatever takes the rest. The mouse on such a line says what a press makes of it, and the page shows it.

## Several at once

With Shift you take several pages, sentences or boxes one after another, or you pull a frame around them. Once a page is selected, a press anywhere on another one takes that page. Then all of them go along with one pull, and you copy, delete and change them together, or put them in a row. For a finger, "Several" in the bar beside the selected page does that.

## Parts

"Make a part", in the menu of a right click and at the left, takes a box out of its page. From then on it lies on the board itself, in a row "Parts" below all pages, and its page shows it from there. Nothing looks any different, and what you change in the part, every page shows.

- **When other pages have the same box, the board says so.** One more press lets them show the part, too. The same means the same content, and a press in there leads to the same. Each page keeps its own name, size and place for it.
- **A small sign at its corner says that a box shows a part.** A press on that leads there. At the left, the part says on how many pages it is, and each press shows the next one.
- **A part is as large as on the first page that shows it,** until you pull its edge. Then all pages have that size, unless they say another one.

## Arrows

An arrow has a tool of its own (`A`), and also comes out of the dot beside a selected box. In a part, one is enough for all pages that show it: drawn to the menu of one page, it opens the menu of each.

## Try it

With "Try" (`G`), a press on a page makes it fill the window, and it works like an app: a button follows its arrow, a field can be typed in, a switch turns, and a list scrolls. Whatever others draw meanwhile is there at once, and nothing that you do there changes the drawing. The small button at the right edge leads back to the board, and so do Escape and the back button of a phone.

## Look around

- **The die in the lower right corner turns the board:** press one of its four faces, pull it, or use the keys `1` to `4`. From the side, the layers of a page come apart, so one sees what lies in what.
- **With more than three pages,** "Pages" at the lower left or Ctrl+K finds one by its name.
- **Whoever else is there** has a round sign at the upper right edge. A press on it follows them, until you move the board yourself.

## Copy, paste, and an agent

Ctrl+C, Ctrl+X and Ctrl+V are for the board while it has the focus and nobody types. They take a page or a box to another board, or into a chat and back, and several at once stay as they lie to each other.

**Any agent can draw here without a connection.** "Copy for an agent", behind the three dots at the lower left, copies the whole board along with its language. Paste that into its chat, say what you want, and press Ctrl+V on the board with its answer.

## The ink

Behind the same three dots there are five colors. All of the board is drawn in the one that you press, and your browser keeps that, too.
