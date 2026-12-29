# Speed

## What an app downloads

[The small app](../README.md#use-it-in-an-app) is about 86 KB, compressed and with everything in it. An app loads only the parts that it imports:

- **An app that stays in `bones`** loads nothing of what goes beyond flat colors. A dressed look adds about 11 KB, and one in which [things have a thickness](looks.md#things-that-one-can-press), or panels stand at an angle, 6 KB more.
- **What [code draws by itself](code.md#what-code-draws-by-itself)** adds about 13 KB, with light, glass and round things. [A chart](charts.md) needs that as well, and is 19 KB more, with its ring and its meter. [A scene](scenes.md) is 16 KB more, and both together 32.
- **A board** is about 256 KB. An app without one loads none of it.
- **Trying a page** on a board comes with an `import()` of its own, as soon as the board is at rest.

`bun run size` says how large each part is. Each has a budget, and CI refuses whatever goes beyond it.

## What makes a page quick

- **Nothing runs while nothing changes.** There is no timer and no frame in a page at rest.
- **One change is one picture,** however much comes in at once. Only rows that glide take a few more, for a quarter of a second.
- **Only what is different is worked out again.** For a list, that needs items that get replaced and never changed: [Lists](code.md#lists).
- **HTML comes first.** The browser shows the page as plain HTML, and the engine takes over as soon as it can. Without a graphics card, on paper, in somebody's own colors, and once it's translated, the HTML is the page.

## Long lists

**Give the rows of a long list a height,** such as `row.many.high(72)`. From 200 rows on, only those around what one sees exist then, so a list of 1,000 costs no more than one of 200. That works for rows below each other. The browser's own search only finds words in rows that exist. For whoever has larger letters, each row gets as high as its words, so up to 1,000 of them exist then. In a longer list, all rows stay equally high, and are as much higher as the letters are larger. What still has no room in one is cut off there.

## Measure it

http://localhost:3061/chats/?count=1000&costs is a list of 1,000 chats [beside the lab](lab.md#the-lab-of-this-repository), and a corner of it says what a picture costs on your device.

These scripts run by hand, while nothing else runs, and with `bun run dev` beside them. Each says at its top what it can do:

| Script                            | What it measures                                                     |
| --------------------------------- | -------------------------------------------------------------------- |
| `node scripts/speed-list.mjs`     | A list that somebody scrolls and presses, with 20 chats and 1,000    |
| `node scripts/speed-rows.mjs`     | What a picture costs while rows of a list glide to their new places  |
| `node scripts/speed-looks.mjs`    | What a picture of each look costs the graphics card                  |
| `node scripts/speed-pictures.mjs` | A large board, while somebody zooms, pushes it and carries ten pages |
| `node scripts/speed-land.ts`      | How long a board takes to find the place for a box                   |
| `node scripts/speed-board.ts`     | How long a board takes to hear what others draw, and a large stroke  |
