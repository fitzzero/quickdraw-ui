# Speed

## What an app downloads

[The small app](../README.md#use-it-in-an-app) is about 82 KB, compressed, with all that its page needs to be there and to work. Right behind it comes [what draws the page](#what-comes-behind-the-page), with another 36 KB. An app loads only the parts that it imports:

- **An app that stays in `bones`** loads nothing of what goes beyond flat colors. A dressed look adds about 15.5 KB, and one in which [things have a thickness](looks.md#things-that-one-can-press), or panels stand at an angle, 6 KB more.
- **[Words that stand out](code.md#words-that-stand-out) in a text** add about 6 KB, and [what people type](code.md#what-people-type) 2.5 KB more.
- **[A table](drawing.md#tables)** adds about 10.5 KB, [a choice](drawing.md#choosing) about 11.8 KB, and [a slider](drawing.md#sliders) about 3.9 KB.
- **What [code draws by itself](code.md#what-code-draws-by-itself)** adds about 19 KB, with light, glass and round things. [A chart](charts.md) needs that as well, and is 19 KB more, with its ring and its meter. [A scene](scenes.md) is 16 KB more, and both together 34.
- **Several pages** are about 8.5 KB, for [the way from one to the next](pages.md) and what a device keeps of them. An app with one page loads none of it.
- **A board** is about 313 KB. An app without one loads none of it.
- **Trying a page** on a board comes with an `import()` of its own, as soon as the board is at rest.

`bun run size` says how large each part is, and for two apps also what comes first and what later. Each has a budget, and CI refuses whatever goes beyond it.

## What is there before any script

[Our own program](develop.md#finished-files) writes each page into its HTML. So one sees it as soon as that is there, and [whatever somebody does on it until the script comes](pages.md#what-a-build-writes) counts. On a slow phone with a slow line, one saw the page after 0.3 seconds instead of 1.1, and it worked as early as before. With any other tool, [a build or a server of your own](code.md#a-page-that-is-there-before-its-script) can write it.

## What comes behind the page

**First, the browser shows the page as HTML, and all of it works.** One can press, type, scroll, open a menu, and have it read out. Then comes the script that draws: the painter, its letters, the layout of the engine, and the rows that glide. Most apps write nothing for that.

- **Nobody sees when it comes.** The browser draws every look as well, with its light and its shadows. And whoever does something in that moment goes on with it: a word that is half there, a finger on the glass, an open menu, the focus, and where somebody has scrolled to.
- **Until then, nothing glides.** A row goes to its new place at once, and nothing comes toward the mouse.
- **When it doesn't come, the page stays HTML, and works.** So it is without a line, or when a release of your app has taken the old files away. The page asks four times more in the first seconds, then as soon as the browser is online again, and whenever somebody comes back to the tab. One line in the console says so, and nothing is thrown. Vite tells the window of each try, as for every script that comes later: whoever loads the page anew at `vite:preloadError` does that here, too.
- **Where the browser draws anyway, nobody loads it:** with `isPlain`, and in somebody's own colors.
- **[Our own program](develop.md#finished-files), Vite, webpack, Rollup and Next.js make two scripts by themselves.** Ours also names what both of them share in each HTML. esbuild makes two with `--splitting --format=esm`, and bun with `--splitting`. Those two put what both scripts share into a third one. So name that in the page, with a `modulepreload`, or it comes a trip later. Without any of this, all of it is one script, and the small app is 113 KB.
- **When all of it has to be one classic script,** as with `format: "iife"`, Vite and esbuild put it together by themselves. Rollup alone refuses until you say `inlineDynamicImports: true`, and also when `output` has a `file` and no `dir`.
- **`script-src 'self'` is enough** for a page with a strict policy.
- **It's one more file.** Whoever lists the files of an app by hand, such as for a service worker, adds it there.
- **The first script keeps the address that the bundler gave it.** With Vite and Rollup, the second one takes what both need from there. When a server adds something to that address, such as `?v=2`, a browser loads it as another file, and the app runs twice. So leave that away. With Vite, the files of each version have names of their own anyway, and with Rollup alone they do with `entryFileNames: "[name]-[hash].js"`.

### One trip less

A page asks for that script when its first one has run. It can also name it in its HTML, and then both are on their way at the same time. With Vite, `vite.config.js` does that:

```js
/** Names the script that draws, at the end of the page. */
const ahead = {
  name: "ahead",
  transformIndexHtml: {
    order: "post",
    handler: (html, { bundle = {} }) =>
      Object.values(bundle)
        .filter(({ name }) => name === "engine")
        .map(({ fileName }) => ({
          tag: "link",
          injectTo: "body",
          attrs: { rel: "modulepreload", fetchpriority: "low", href: `/${fileName}` },
        })),
  },
};
export default { plugins: [ahead] };
```

A build or a server that [writes the page itself](code.md#a-page-that-is-there-before-its-script) finds the name of that file in Vite's `manifest.json`, at the entry with the `name` "engine".

**Measure it before you keep it.** On a slow phone with a slow line, the engine drew 0.2 seconds earlier, but only from a host that sends first what is urgent. From any other, both scripts share the line, and the first press worked 0.1 seconds later. On a usual line, it changed nothing: the phone was still busy with the first picture when the script came.

## What makes a page quick

- **Nothing runs while nothing changes.** There is no timer and no frame in a page at rest.
- **One change is one picture,** however much comes in at once. Only rows that glide take a few more, for a quarter of a second.
- **Only what is different is worked out again.** For a list, that needs items that get replaced and never changed: [Lists](code.md#lists).
- **HTML comes first.** The browser shows the page as plain HTML, and the engine takes over as soon as [its script](#what-comes-behind-the-page) is there. Without a graphics card, on paper, in somebody's own colors, and once it's translated, the HTML is the page.
- **A drawing can be there as data.** Then no page puts it in order or looks for mistakes in it when it begins, and none has to load the words of a drawing: [In a finished app](short-text.md#in-a-finished-app).

## Long lists

**Give the rows of a long list a height,** such as `row.many.high(72)`. From 200 rows on, only those around what one sees exist then, so a list of 1,000 costs no more than one of 200. That works for rows below each other, and for cards in `row.wraps` when each card has a width and a height, such as `column.wide(300).rest.high(220).many`. The browser's own search only finds words in rows that exist. For whoever has larger letters, each row gets as high as its words, so up to 1,000 of them exist then. In a longer list, all rows stay equally high, and are as much higher as the letters are larger. What still has no room in one is cut off there.

**The same goes for [a table](drawing.md#tables),** and only rows that somebody has seen say how wide its columns are. So a column can get wider when a longer word comes into sight, and it never gets narrower again. A number in the head, such as `.wide(120)`, keeps it as it is. To scroll through 10,000 rows with six columns takes the browser about as long as a list in which each box has a width.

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
