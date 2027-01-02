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
- **"Table" stands beside "Row" and "Column",** and lets all rows in a box line up. How wide a column is, [its head says](drawing.md#tables). So a pull on the edge of a box in any row changes the whole column, and so does a press on the line below it. A box that has a width of its own only changes itself, until you press "as its column".
- **"Lines" is for a field, a title, a text, a button or a link:** on a field, a number says how many lines high it is, and with "Up to" it starts at one line and grows while somebody writes. On a title, text, button or link, "At most" caps how many lines it takes and ends overflowing words in "…".
- **"Takes" says what somebody types there,** such as an email address or a new password. In the app, a phone shows the right keys for that, and the browser can fill it in. For a date, a birthday, a time or a color, a press opens what the device has for that, and for files or a picture, it opens somebody's own files.
- **"Add a label" and "Add a mistake"** put a text above the field or below it that is [for that field](drawing.md#fields) already, and you can write it at once. When the field stands in a row, beside a button, they go above and below that row. What a field looks like with its mistake is one of its states, and a choice, a slider and a switch can have both texts as well.
- **A selected row or column shows how it works:** a plain line beside a box that is as large as its content, a number beside one that has one, and a spring beside whatever takes the rest. The mouse on such a line says what a press makes of it, and the page shows it.

## Several at once

With Shift you take several pages, sentences or boxes one after another, or you pull a frame around them. Once a page is selected, a press anywhere on another one takes that page. Then all of them go along with one pull, and you copy, delete and change them together, or put them in a row. For a finger, "Several" in the bar beside the selected page does that.

## Parts

"Make a part", in the menu of a right click and at the left, takes a box out of its page. From then on it lies on the board itself, under "Parts" below all pages, and its page shows it from there. Nothing looks any different, and what you change in the part, every page shows.

- **When other pages have the same box, the board says so.** One more press lets them show the part, too. The same means the same content, and a press in there leads to the same. A box stays as it is when any press, on any page, would lead elsewhere after that. Each page keeps its own name, size and place for it.
- **A small sign at its corner says that a box shows a part.** A press on that leads there. At the left, the part says on how many pages it is, and each press shows the next one.
- **A part is as large as on the first page that shows it,** until you pull its edge. Then all pages have that size, unless they say another one.

**Beside each part stand all of its states:** as usual, signed out, loading, failed. They are the same ones as in [the lab](lab.md), and nobody draws them. They follow from the part while your hand is still down, so whoever changes the menu sees at once what that does to somebody who is signed out.

<img src="pictures/looks-of-a-part.webp" width="520" alt="The sidebar of a garden on a board. Beside it stand four smaller pictures of it: as usual, loading, failed, and signed out. That one has a ring around it, and the sidebar itself shows it: at its lower end stands &quot;Sign in&quot;." />

- **A press on one of them shows it in the part itself,** so you can draw in that state. That's only in your own window, as with every state.
- **Pull one of them into a page, and that page always shows the part like that:** the sidebar signed out, on the page where one signs in. A sidebar or a bar goes to the side of the page that it covers, and what is there makes room. A box that shows the part already is only in another state then. A menu that lies open in one of them is closed there. Whatever you look at in the part itself, such a page stays as it is.
- **"Shows it" in the editor says the same** for a box that shows a part, with all states that the part knows. "As usual" leaves it to the app again. In [short text](short-text.md), it's `Sidebar: same as Sidebar, as signed out`, and you can paste `set Welcome.Sidebar: as signed out` onto the board as well. That takes a state that is drawn in the part already, or the board only says that it knows none like that.
- **They never lie on anything, and nothing makes room for them.** With a page in the way, they go below the part. Where there is no room either, "9 states" stands beside its name, and each press on that shows the next one.
- **"States of the parts" behind the three dots at the lower left** turns them off, for you alone.

## Arrows

An arrow has a tool of its own (`A`), and also comes out of the dot beside a selected box. In a part, one is enough for all pages that show it: drawn to the menu of one page, it opens the menu of each.

## Try it

With "Try" (`G`), a press on a page makes it fill the window, and it works like an app: a button follows its arrow, a field can be typed in, a choice opens its list, one can pull a slider, a switch turns, and a list scrolls. Whatever others draw meanwhile is there at once, and nothing that you do there changes the drawing. The small button at the right edge leads back to the board, and so do Escape and the back button of a phone.

## Walk through it

Some boards have steps, like a talk: a few words for each, and what they are about. [An agent writes them](#copy-paste-and-an-agent), one line for each, or an app puts them [beside the drawing](board.md#steps-to-walk-through). Then there is a button at the lower left, "Walk through it". All bars go away, the words stand at the lower edge, and what comes later isn't there yet.

<img src="pictures/walk.webp" width="830" alt="The fourth of nine steps on a board. An arrow leads to a box called Door in a server, and a ring stands around that box. The places for two more boxes are still empty. Below that stand the words of the step, &quot;It goes to the server. At the door somebody asks: is it really Ada, and is she in this chat?&quot;, with a button to go back, &quot;4 of 9&quot;, and one to go on." />

- **A click goes on,** and so do →, Space, Enter and a clicker for talks. ← goes back, and Escape or the cross ends it. With a finger, a tap goes on and a swipe goes both ways.
- **The view flies to what the step is about.** Whoever presses three times flies once. With less motion in the settings of your computer or phone, it's simply there.
- **A ring closes around the box that is meant** among all others, and an arrow that comes with a step draws itself. What stands at the edges of boxes is for whoever draws, so it's away meanwhile.
- **Look around whenever you like,** with a pull, the wheel or two fingers. "3 of 9" becomes "Back to step 3" then, and the next step goes on from there.
- **Afterwards everything is as it was:** the tool that you had, the states that you looked at, and the threads. The button goes on at the step where you were.

Nobody can draw while they walk. But whatever others draw meanwhile is there at once, and the steps go along with it.

## Look around

- **The die in the lower right corner turns the board:** press one of its four faces, pull it, or use the keys `1` to `4`. From the side, the layers of a page come apart, so one sees what lies in what.
- **Whatever you see from there, you can press:** a box down to its sides, an arrow, a sentence, and the small words for states at the corner of a box. A question stands beside its box from each side. A pull turns the board further, and as soon as you draw or type, you are back at the front.
- **What is in front and what is behind,** you see from there as well, when [the drawing says it](drawing.md#what-a-box-is). A box in front of another one stands above it. A page in front of another one floats above the board, with its shadow below it. One that is behind lies below the board, and you see through the board to it.
- **A page or a box that is `turned`** stands there at an angle, with all that is in it. You can press everything on it where you see it. When you look at its back, there is nothing on that, and a press takes the box itself.
- **With more than three pages,** "Pages" at the lower left or Ctrl+K finds one by its name.
- **Whoever else is there** has a round sign at the upper right edge. A press on it follows them, until you move the board yourself. When they look from the side, you do, too.

## Copy, paste, and an agent

Ctrl+C, Ctrl+X and Ctrl+V are for the board while it has the focus and nobody types. They take a page or a box to another board, or into a chat and back, and several at once stay as they lie to each other.

**Any agent can draw here without a connection.** "Copy for an agent", behind the three dots at the lower left, copies the whole board along with its language. Paste that into its chat, say what you want, and press Ctrl+V on the board with its answer. Ask it for a walk through its plan, and it writes a line for each step. Then you [walk through that](#walk-through-it) in the place of reading it.

## The ink

Behind the same three dots there are five colors. All of the board is drawn in the one that you press, and your browser keeps that, too.
