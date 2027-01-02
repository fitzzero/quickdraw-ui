# A lab for your app

The lab shows every part and every page of an app, each in all its states side by side: as usual, signed out, loading, empty, with its menu open. Nobody writes a list of them. All of that is in the drawings already, so whoever draws one more state sees one more picture in the lab. On a board, [the same ones stand beside each part](by-hand.md#parts).

![The lab. At the left stands a list of all parts and pages with the number of their states. Beside it, a page for a phone stands there several times: as usual, empty, and with something open on top.](pictures/lab.webp)

## What you write

The lab is a page of its own beside the app. For [the small app](../README.md#use-it-in-an-app) in the README, these two files are all of it.

`lab.ts` says which drawings there are, and which looks:

```ts
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { openLab } from "@fitzzero/quickdraw-ui/web/lab";
import Dinner from "./drawing";

openLab(document.body, {
  drawings: { dinner: Dinner },
  skins: { Plain: withoutNames(bones), "With names": bones },
});
```

`lab.html` gives it the whole window:

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <meta name="color-scheme" content="light dark" />
  <title>Lab</title>
  <body style="margin: 0; height: 100dvh">
    <script type="module" src="lab.js"></script>
  </body>
</html>
```

Your bundler makes `lab.js` out of `lab.ts`, as it does with the app. With `npx vite`, the lab is at `/lab.html`. There is no command to run and nothing to set up, and a new drawing is one more word in `drawings`.

**With [our own program](develop.md),** that HTML is `public/lab.html`, and names the script from there: `../lab.js`, or `../src/lab.js`. Then the lab is at `/lab`. A finished app has it, too, so delete `dist/lab.html` when nobody should see it there.

- **`drawings` are what `drawing({ … })` gives you,** each by a name that people will look for, such as that of its file. Several of them can hold the same box, such as a frame around all pages that each takes from one file. The lab shows that one once.
- **`skins` are the looks of your app, by their names.** The first one is the usual one. Without `skins`, everything is in the bones.
- **Where each drawing has a look of its own,** give a function. It gets the name of the drawing: `skins: { Ours: (name) => looks[name] }`.
- **`home: "/"` puts a link above the list,** back to the app.
- **The element needs a size,** and the lab uses all that stands behind the `#` of the address. So it can't share a page with something else that does.
- **`openLab` gives back `{ close }`,** for an app that opens the lab in a page of its own framework.
- **Leave it out of what people download.** The lab is about 143 KB, compressed, and 31 more for what draws it. On a page of its own, no other page loads any of it.

## What one sees

- **At the left are all parts and pages,** by the drawing that they come from, each with the number of its states. A part is whatever more than one page shows, and whatever lies beside the pages in a drawing. A page for a phone has no entry of its own, and neither has a part of it that the page for a desk has as well: "Width" shows both. The field at the top finds them by their names, and Enter goes to the first one.
- **In the middle are all states of the one that you pick.** Above them, when the part or page has inputs, a short line says what it asks for (`E-mail address: email, can be wrong · Shirt size: one out of a list`), straight from the drawing. Then comes the usual state, one more for every other state in it, and one for everything that can lie on top. They never come in every combination: five lists with three states each would make 243 pictures, and nobody looks at so many. But what needs two states at once comes with both of them: the words "The server is slow" stand below "loading, slow". A part in there has its other states at its own place, and only goes along: on a page for somebody who is signed out, the sidebar is signed out as well. What is wrong with a field stands beside it, so a page has that look itself, also when the field is a part of its own. A page that always shows a part [in one state](drawing.md#lists-states-and-what-scrolls) has none of its others.
- **A part is as large as on the first page that shows it.** It says on how many pages it is, and a press on that leads there.
- **A press on one of them opens it alone, and it works there** as with ["Try"](by-hand.md#try-it) on a board: a button follows its arrow, a field can be typed in, and a list scrolls. Escape goes back to all of them.
- **The switches above are for all of them at once.** Each choice is a link, so the back button takes it back.

| Switch              | What it does                                                                                                                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width               | On a desk or on a phone. When there's a page `Home phone` beside `Home`, that's the one that you see on a phone. The same goes for a part with one name on both, such as `Frame.Header` and `Frame phone.Header`. Any other page is only as wide as a phone then, so you see whether it fits. |
| Light               | By day or at night.                                                                                                                                                                                                                                                                           |
| Skin                | One of your `skins`.                                                                                                                                                                                                                                                                          |
| Words               | Long ones are those of the drawing, twice. Of short ones, only the first word is left. They never come from chance, so you always see the same.                                                                                                                                               |
| Buttons             | All of them on, off or disabled, as code can turn them.                                                                                                                                                                                                                                       |
| Fields and pictures | Empty, or with something in them.                                                                                                                                                                                                                                                             |

## An address for each state

Whatever you see stands in the address, such as `lab.html#dinner/Dinner?on=phone&light=dark&words=long`. Whoever opens it sees the same, also tomorrow and on another machine. So you can send it to somebody, and a test can open it and compare its picture with an older one.

Behind the `#` stands the name of the drawing and then the address of the box, or only the name of the part. After the `?` comes what isn't as usual:

- `state=` is what stands above one of them, such as `signed+out`, and opens it alone. `state=usual` is the first one.
- `on=phone`, `light=dark`, and `skin=` with the name of one of yours.
- `words=short` or `long`, `buttons=on`, `off` or `disabled`, and `fields=filled`.

## For an agent

An agent needs no picture to know what a part can look like, and no browser:

```ts
import { statesAsText } from "@fitzzero/quickdraw-ui/lab";
import Dinner from "./drawing";

for (const { says, text } of statesAsText({ dinner: Dinner }, "Dinner")) {
  console.log(`# ${says}\n${text}`);
}
```

That's each state as [short text](short-text.md), with only what is there in it. When the part or page has inputs, the list starts with `{ says: "asks for", text }` from [`inputsOf`](forms.md#what-a-page-asks-for). It's about a fifth as long as the same in HTML. `statesAsText(drawings, "Home", { on: "phone" })` is for the page on a phone. Where a part stands in there that is a part of its own, the text says `same as`, and one asks for that one by its name.

## What it doesn't show

- **No data of your app.** It has no code behind it. So it says the examples in your drawings, or else the names of the boxes.
- **No two states at once, unless something needs both.** Only boxes with the same word go together, such as two lists that are loading. And a state that is only there in another one brings that along.

## The lab of this repository

The lab of this repository is at https://fitzzero.github.io/quickdraw-ui/, with every drawing in it, as of the last release. Whoever has a checkout finds it at http://localhost:3061 after `bun run dev`. These pages are beside it. Each is a folder in `demo`, and the browser tests open the same ones. On the public page they have the same names, such as https://fitzzero.github.io/quickdraw-ui/dinner/. Nothing that you do there leaves your browser.

| Page                            | What it shows                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| http://localhost:3061/dinner/   | [The small app](../README.md#use-it-in-an-app).                                                                                                                                                                                                                                                                                                                                                                                                             |
| http://localhost:3061/chats/    | A chat page with code behind it: make a chat, send a message, watch who comes online. With `?count=1000&costs` it has 1,000 chats, and says what a picture costs. With `?faces`, there's a face in each. Until it has come, one sees a letter.                                                                                                                                                                                                              |
| http://localhost:3061/talk/     | What somebody finds behind a chat: it opens at the newest message, the field below it grows while you write, and somebody else writes now and then. What you send waits until the server has it: 700 milliseconds, or 300 with `?after=300`. `**Bold words**`, `` `code` ``, links and addresses in there [stand out](code.md#what-people-type).                                                                                                            |
| http://localhost:3061/menus/    | "Plans", with three menus at their buttons.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| http://localhost:3061/join/     | "A berth for your boat", a form with [labels, mistakes and a password](drawing.md#fields). Leave a field empty, and it says what is missing. With `?in`, it's the page on which one signs in. On a phone, one sees which keys come up.                                                                                                                                                                                                                      |
| http://localhost:3061/members/  | "Members", with a title and names that one changes where they stand. With `?after=300`, its server takes 300 milliseconds for each answer.                                                                                                                                                                                                                                                                                                                  |
| http://localhost:3061/scores/   | "High scores", a list in which somebody rises every now and then.                                                                                                                                                                                                                                                                                                                                                                                           |
| http://localhost:3061/meters/   | "Rain barrels", with a meter in each row, a small chart and a bit of light behind the page, all of it [drawn by code](code.md#what-code-draws-by-itself). With `?count=1000`, there are more of them, and `?look=quickdraw` puts on a look of the garden.                                                                                                                                                                                                   |
| http://localhost:3061/toys/     | "Toy box": [round things with their shadows](code.md#round-things-and-their-shadows), and a caterpillar that goes over one card and below the next one. With `?light=dark` or `?light=light`, it's only the one side of its look, and with `?still`, nothing moves.                                                                                                                                                                                         |
| http://localhost:3061/charts/   | [A chart](charts.md) of the messages of a week. Two presses go into a day, and two more into one kind of messages in it. All that somebody does with it can stand in the address: `?look=night` or any other look of the garden, `?path=day-0,words`, `?at=133800`, `?chosen=photos` and `?front`.                                                                                                                                                          |
| http://localhost:3061/harbour/  | A harbour that somebody has made up, with [a scene](scenes.md) behind its first page, a chart behind its second one, and a flight between them. New numbers come every two seconds, or none with `?still`. One can play its last day, and "On a wall" shows only the scene. The address says all of it, such as `?page=power&path=day-0,crane`.                                                                                                             |
| http://localhost:3061/garden/   | One page in four looks. [garden/README.md](../garden/README.md) is how to add another.                                                                                                                                                                                                                                                                                                                                                                      |
| http://localhost:3061/parts/    | [Parts to take](parts.md), each one alive in four looks, with its code to copy. `?part=menu&look=night` leads right to one, and `&code` to its code. With `&no`, its server says no the first time, and with `&after=300` it takes 300 milliseconds for each answer.                                                                                                                                                                                        |
| http://localhost:3061/things/   | Things that one can press: rows, buttons and switches come toward the mouse, lean and give way. With `?count=300`, it has more of them.                                                                                                                                                                                                                                                                                                                     |
| http://localhost:3061/board/    | A board to [draw on by hand](by-hand.md). With `?ask`, a question comes to the first box after five seconds, as if there were an agent, and a press on it answers. With `?name=My game`, that stands in the upper corner, as an app puts it there. With `?light=night`, it's dark whatever your device says, as in an app that has a switch for that. With `?walk`, there is something to [walk through](by-hand.md#walk-through-it): where a message goes. |
| http://localhost:3061/together/ | Two people at one board, each in a window of their own. There you can cut a line, go on drawing, and put it back. With `?walk`, an agent draws one row of pages after another, and a press on its star follows it.                                                                                                                                                                                                                                          |
| http://localhost:3061/tried/    | One page that somebody tries, without a board around it.                                                                                                                                                                                                                                                                                                                                                                                                    |
| http://localhost:3061/same/     | How well the engine and the browser agree on whatever device opens it: first in numbers, with 2,000 random screens and 200 with a menu at one of their boxes, then as pages that blink between both.                                                                                                                                                                                                                                                        |

`bun run look office` says what is still wrong with a look in `garden`, and takes pictures of it.
