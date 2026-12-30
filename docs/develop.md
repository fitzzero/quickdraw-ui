# One command for an app

`quickdraw-ui dev` shows an app while you write it, and brings each change into the page that is open. What you have typed, opened and scrolled there stays. `quickdraw-ui build` makes finished files, for any host. Nobody writes a config file for either of them.

They need Node 22 or newer, and [esbuild](https://esbuild.github.io), which your app installs itself. So whoever has a bundler already gets no second one, and goes on with theirs.

## A whole app

These are all files of an app with three pages and a server: 59 lines of code beside its drawing. [Several pages](pages.md) says what stands in there.

`package.json` has the commands. npm writes the rest of it:

```json
{
  "type": "module",
  "scripts": {
    "dev": "quickdraw-ui dev http://localhost:4000",
    "build": "quickdraw-ui build",
    "start": "node server.ts"
  }
}
```

`src/drawing.ts` is what one sees:

```ts
import { drawing, link, row, same, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Bar: row({ Dishes: link("Dishes"), About: link("About") }),
  "All dishes": screen.scrolls({
    Bar: same("Bar"),
    Question: title("What do we eat tonight?"),
    Dish: row.many({ Name: link("Soup").example }),
  }),
  "One dish": screen.scrolls({
    Bar: same("Bar"),
    Name: title("Soup").example,
    How: text("Cut all of it, and boil it.").example,
  }),
  "About us": screen({ Bar: same("Bar"), Hello: title("We are hungry") }),
  "Not found": screen({ Bar: same("Bar"), Sorry: title("There is nothing here") }),
});
```

`src/app.ts` says which page stands at which address, and hands that out as `app`:

```ts
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Now, type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
import Drawing from "./drawing";

type Dish = { id: number; name: string; how: string };
type Shared = { dishes?: readonly Dish[] };

const bar = ({ here }: Now<Shared>) => ({
  Dishes: { to: app.to("/"), on: here.path === "/" },
  About: { to: app.to("/about"), on: here.path === "/about" },
});
const all: Page<Shared> = {
  tab: "Dishes",
  show: (now) =>
    fill(Drawing, "All dishes", {
      Bar: bar(now),
      Dish: each(now.dishes, ({ id, name }) => ({
        Name: { says: name, to: app.to("/dish/[id]", { id }) },
      })),
    }),
};
const one: Page<Shared, "/dish/[id]"> = {
  tab: ({ dishes, id }) => dishes?.find((dish) => `${dish.id}` === id)?.name ?? "A dish",
  show: ({ dishes, id, ...now }) => {
    const { name = "", how = "" } = dishes?.find((dish) => `${dish.id}` === id) ?? {};
    if (dishes && !name) return nowhere;
    return fill(Drawing, "One dish", { Bar: bar(now), Name: name, How: how });
  },
};
const about: Page<Shared> = {
  tab: "About",
  show: (now) => fill(Drawing, "About us", { Bar: bar(now) }),
};
const nowhere: Page<Shared> = {
  tab: "Not found",
  show: (now) => fill(Drawing, "Not found", { Bar: bar(now) }),
};
export const app = pages(
  { "/": all, "/dish/[id]": one, "/about": about },
  {
    nowhere,
    skin: withoutNames(bones),
    follow: (set) =>
      void fetch("/api/dishes").then(async (answer) => {
        const dishes = (await answer.json()) as Dish[];
        set(() => ({ dishes }));
      }),
  },
);
```

`server.ts` has the dishes, and sends the finished app. Any other server does as well:

```ts
import { createServer } from "node:http";
import { serve } from "@fitzzero/quickdraw-ui/node";

const dishes = [
  { id: 1, name: "Soup", how: "Cut all of it, and boil it." },
  { id: 2, name: "Pancakes", how: "Stir it, fry it, and turn it once." },
];
const finished = serve("dist");
createServer((request, response) => {
  if (request.url === "/api/dishes") response.end(JSON.stringify(dishes));
  else finished(request, response);
}).listen(process.env.PORT ?? 4000);
```

Then start it, and open the address that it says:

```bash
npm install @fitzzero/quickdraw-ui
npm install --save-dev esbuild
npm run dev
```

The server runs in a window of its own, with `node --watch server.ts`. For a file that ends with `.ts`, that has to be Node 22.18 or newer. npm can say that it hasn't run a script of esbuild. That's fine, because nothing here needs it.

**Install the package before you call it.** In a folder without it, `npx quickdraw-ui` asks npm for another one with that name, and that one isn't ours.

## What it finds by itself

Each of these has one place, and by standing there it counts:

| Where                               | What it is                                                                                                                                                                                                                                                                                      | Without it                                                                                                                      |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `src/app.ts` or `app.ts`            | The app: `export const app = pages(…)`.                                                                                                                                                                                                                                                         | Then it's `index.html` alone, for one page without addresses, [as in the README](../README.md#use-it-in-an-app).                |
| `src/main.ts` or `main.ts`          | What runs first in the browser, for an app that has more to do there than `app.play`.                                                                                                                                                                                                           | `app.play` in the element with the id `app`. While you develop, [`watch(console.warn)`](code.md#while-you-develop) comes along. |
| `index.html`                        | The HTML around all pages, such as for `lang="de"`. It needs an element with the id `app`, as large as the window. The script comes in by itself.                                                                                                                                               | One is made. Its ground has the color of your look by day and at night, and it names the icons that lie in `public`.            |
| `public/`                           | Goes out as it is: `robots.txt`, `sw.js`, `site.webmanifest`, and as icons `favicon.svg`, `favicon.ico` and `apple-touch-icon.png`.                                                                                                                                                             | Nothing.                                                                                                                        |
| `public/board/[id].html`            | A document of its own at `/board/[id]`, beside the pages of the app. What it asks for is built as well, scripts and style sheets, such as `../../src/board.ts`. [The lab](lab.md#what-you-write) is one of these.                                                                               |                                                                                                                                 |
| `import inter from "./inter.woff2"` | The address of that file, and so it is with a picture, a sound or a film. For TypeScript, one line in a file such as `src/files.d.ts` says so: `declare module "*.woff2" { const address: string; export default address; }`.                                                                   |                                                                                                                                 |
| `.env`                              | `process.env.PUBLIC_API` in the code. **Only names that begin with `PUBLIC_` or `NEXT_PUBLIC_` get into a page,** because everybody can read them there. All others are nothing in it. What is set outside of the file counts more. `process.env.NODE_ENV` is `"production"` in a finished app. | `undefined`.                                                                                                                    |

- **All of these can end with `.js` as well,** and a script in an HTML file can ask for either: `main.js` means `main.ts` when there's only that one.
- **`app.ts` also runs without a browser.** Nobody else knows which pages it has, so the program runs that file once in Node. Whatever needs `document`, `window` or `localStorage` before somebody opens a page belongs into `src/main.ts`, which then calls `app.play` itself.
- **A `tsconfig.json` counts,** with its `paths`. Nothing here looks for mistakes in types: your editor does that, or `npx tsc --noEmit`.

## The words of the program

```
quickdraw-ui dev [http://localhost:4000]     shows the app, and each change by itself. That address answers what isn't the app's
  --port 3000                                this port and no other
  --host                                     also for a phone in the same network, and behind a proxy
quickdraw-ui build                           makes finished files, in dist/
  --to www                                   in this folder
  --at-most 80                               only when no page needs more KB than that before it works
quickdraw-ui start [http://localhost:4000]   sends the finished files. That address answers what isn't the app's
  --port 3000                                this port, and not the one that PORT says
  --from www                                 out of this folder
```

Without `--port`, it's 3000, or the next one that is free.

## When you save a file

- **A page with [a file of its own](pages.md#the-code-of-each-page-can-come-later), or its drawing, changes in the open page.** Its elements stay, with the focus and the half of a sentence. `show`, `tab` and `skin` are the new ones at once. The state stays, and when `start` has a new name in it, that one comes along. `follow` ends and begins anew.
- **What all pages begin with loads the page once,** by itself: `app.ts`, your look, and whatever they import. You are where you were, with the words that you've typed, and with whatever was on or off in what the pages share. In the app above, all pages stand in `app.ts`, so each change does that. With a file for each page, it's quicker, and less goes away.
- **A file that you save runs once more,** and so does each one that imports it. All others stay as they are, with what they keep in variables of their own, such as a line to your server.
- **A mistake is one line above the page,** with the file and the line: `src/dish.ts:29: Expected "}" but found ";"`. The page goes on with what was right before, and that line goes with the mistake. When it only shows once the code runs, the line has the file, `src/dish.ts: nobody is not defined`, and the console says where in there.
- **What npm installs meanwhile** counts from the next start on. A package that is linked, such as one from the same repository, counts at once.

## The app's own server

`quickdraw-ui dev http://localhost:4000` has your app and your server at one address. So nobody needs CORS, cookies work, and so do sockets and whatever else stays open. What the server gets still has the `Host` that somebody has opened.

This is what an address gets. The first one that fits counts:

1. **`/assets/…` is what the program has made.** When there's no such file, that's 404. So no file of yours can stand there, and no folder in `public` is called `assets`.
2. **A file in `public`.**
3. **A document of its own, or a page of the app,** when somebody opens it. So `/dishes` can be a page, and also what the server answers when code asks for it.
4. **Your server.** All that comes from there goes to the browser as it is.
5. **The app's `nowhere`,** with 404, when somebody opens an address that nobody has.

When your server is away for a moment, as with `node --watch` after each change, whoever only reads something waits up to five seconds for it.

## On a phone, or in a cloud workspace

**Without `--host`, only your own computer gets an answer,** and only under `localhost`, `127.0.0.1` or a name that ends with `.localhost`. Otherwise somebody else's page could read your code through a name of its own that leads to you.

**With `--host`, everybody in your network can open the app,** and also ask your server. The program says at which addresses. That's for a phone beside you, and for a workspace that somebody else's proxy leads to. A page that is open only needs answers over http, so any proxy lets its changes through.

## Finished files

`quickdraw-ui build` puts them into `dist/`, and says how large they are, compressed: `A page needs 66.6 KB, and 29.2 KB come later.`

- **`index.html` is for every address of the app.** `404.html` is the same file, because many hosts send that one for whatever they don't have. With any other host, say that it should send `index.html` then.
- **Everything in `assets` can be kept for good:** `cache-control: public, max-age=31536000, immutable`. What is in a file stands in its name, so with other code it has another one. All else is only right until your next version: `cache-control: no-cache`.
- **`/api` still leads to your server,** and that's a rule at your host.
- **`public/board/[id].html` is a file with that name.** Your host has to know that it stands at every such address.
- **With a mistake, it says all of them and ends with 1,** and what was in `dist` stays as it was.
- **It empties `dist` before it writes,** but only when there's an `index.html` in it. If something else lies there, such as a server that you've compiled, it says so and stops. A `.git` in there stays, for whoever publishes the folder with git.

## What it doesn't do

- **It doesn't start your server.**
- **A style sheet belongs into an HTML file,** or into your [look](looks.md). Code can't import one, and the program says so.
- **An app stands at the top of its site,** and not below a folder: its files are at `/assets`.
- **There is no https** while you develop. For whatever a browser only does with it, `localhost` is as good.
- **On Windows, nobody has tried it.**
