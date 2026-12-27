# The lab

`bun run dev` serves these pages at http://localhost:3061. Each is a folder in `demo`, and the browser tests open the same ones.

## Every drawing as a page

http://localhost:3061 shows every drawing of this repository as a page: swipe through them, or use the arrow keys. Above the page you pick light or dark, with the names of the boxes or without. The dots at the lower edge are inks: everything is drawn in the one that you pick, and your browser keeps it.

The first page, "Chats", has code behind it and works: make a chat, send a message, watch who comes online. The last three work as well. All others show an example. There, a press follows the arrow of the drawing, and below the page you pick its states.

The engine draws the page in the middle, with WebGL2. "Drawn by" gives it to the browser, which lays out the same page as plain HTML, and nothing moves.

## The others

| Page                            | What it shows                                                                                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| http://localhost:3061/dinner/   | [The small app](../README.md#use-it-in-an-app).                                                                                                                                                                                                    |
| http://localhost:3061/chats/    | The chat page alone, which is best on a phone. With `?count=1000&costs` it has 1,000 chats, and says what a picture costs. With `?faces`, there's a face in each. Until it has come, one sees a letter.                                            |
| http://localhost:3061/talk/     | What somebody finds behind a chat: it opens at the newest message, the field below it grows while you write, and somebody else writes now and then. What you send waits until the server has it: 700 milliseconds, or 300 with `?after=300`.       |
| http://localhost:3061/menus/    | "Plans" alone, with three menus at their buttons.                                                                                                                                                                                                  |
| http://localhost:3061/members/  | "Members" alone, with a title and names that one changes where they stand. With `?after=300`, its server takes 300 milliseconds for each answer.                                                                                                   |
| http://localhost:3061/scores/   | "High scores" alone, a list in which somebody rises every now and then.                                                                                                                                                                            |
| http://localhost:3061/garden/   | One page in three looks. [garden/README.md](../garden/README.md) is how to add another.                                                                                                                                                            |
| http://localhost:3061/things/   | Things that one can press: rows, buttons and switches come toward the mouse, lean and give way. With `?count=300`, it has more of them.                                                                                                            |
| http://localhost:3061/board/    | A board to [draw on by hand](by-hand.md). With `?ask`, a question comes to the first box after five seconds, as if there were an agent, and a press on it answers. With `?name=My game`, that stands in the upper corner, as an app puts it there. |
| http://localhost:3061/together/ | Two people at one board, each in a window of their own. There you can cut a line, go on drawing, and put it back. With `?walk`, an agent draws one row of pages after another, and a press on its star follows it.                                 |
| http://localhost:3061/tried/    | One page that somebody tries, without a board around it.                                                                                                                                                                                           |
| http://localhost:3061/same/     | How well the engine and the browser agree on whatever device opens it: first in numbers, with 2,000 random screens and 200 with a menu at one of their boxes, then as pages that blink between both.                                               |

`bun run look office` says what is still wrong with a look in `garden`, and takes pictures of it.
