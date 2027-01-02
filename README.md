# quickdraw-ui

**People and agents draw an app together, as boxes first. The same drawing then runs as the app.**

<p>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/pictures/film-still.webp" />
    <img src="docs/pictures/film.webp" width="830" alt="A hand draws a page on a board: a question, a list of dishes with a button in each row, and a field. The same page wears three looks. Then it runs: somebody votes for pancakes, and their row moves to the top." />
  </picture>
</p>

**One language:** a drawing is typed code that the compiler checks, or a short text for a chat. **One engine:** it draws the page with WebGL, and real HTML lies on top for the keyboard, the screen reader and the search of a browser. **Any look:** color, light and depth come last, and no look can change what is there, or in which order. There is no React and no CSS framework in it.

## Try it

In your browser, with nothing to install:

- **[A walk through a drawing](https://fitzzero.github.io/quickdraw-ui/board/?walk):** where a message goes, in nine steps. An agent writes such a walk with one line for each step.
- **[A board](https://fitzzero.github.io/quickdraw-ui/board/)** to draw on. Choose the page, pull one, and put boxes in it. What you draw stays in your browser.
- **[The garden](https://fitzzero.github.io/quickdraw-ui/garden/)** is one page in four looks.
- **[The lab](https://fitzzero.github.io/quickdraw-ui/)** has every part and page that is drawn here, in all its states.

<img src="docs/pictures/night.webp" width="830" alt="The page of the garden in the look called Night: dark glass before the light of a city far away. The panel at the left stands at an angle, and one chat has come toward the mouse." />

To change something in this repository, you need [Node](https://nodejs.org) 24 or later, and [bun](https://bun.sh).

```bash
git clone https://github.com/fitzzero/quickdraw-ui
cd quickdraw-ui
bun install
bun run dev
```

- http://localhost:3061/board/ is an empty board. Choose the page, pull one, and put boxes in it. With "Try", it works like an app. [Drawing by hand](docs/by-hand.md) has all of it.
- http://localhost:3061/board/?walk is a board to [walk through](docs/by-hand.md#walk-through-it).
- http://localhost:3061/garden/ is one page in four looks. The keys 1 to 4 change them.
- http://localhost:3061 is the lab: every part and page that is drawn here, in all its states. [Your app can have one](docs/lab.md), too.
- http://localhost:3061/dinner/ is the small app below. [Some more pages](docs/lab.md#the-lab-of-this-repository) are beside it.

## Use it in an app

**Your app doesn't go into this repository.** It needs nothing of the above, only the package from npm. That's JavaScript with types, so esbuild, Vite and Next.js take it without any settings, and so does Node.

This is a whole app. Put these three files into an empty folder.

`drawing.ts` says what is there:

```ts
import { button, drawing, field, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Dinner: screen.scrolls({
    Question: title("What do we eat tonight?"),
    Dish: row.many({
      Name: text("Soup").example.rest,
      Votes: text("2").example,
      "Me too": button("Me too"),
    }),
    Idea: field("Something else?"),
  }),
});
```

`.many` says that there can be any number of them, and `.rest` takes the room that the others leave. An `.example` only shows while somebody draws: code gives the real words.

`main.ts` says what the boxes hold, and what a press does:

```ts
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { bones, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import Drawing from "./drawing";

type Dish = { id: number; name: string; votes: number };
type State = { dishes: Dish[]; idea: string };

const vote = ({ dishes }: State, id: number) => ({
  dishes: dishes
    .map((dish) => (dish.id === id ? { ...dish, votes: dish.votes + 1 } : dish))
    .sort((one, other) => other.votes - one.votes),
});
const add = ({ dishes, idea }: State) => ({
  dishes: idea ? [...dishes, { id: dishes.length, name: idea, votes: 1 }] : dishes,
  idea: "",
});

const dinner: Screen<State> = {
  // What is true when the page opens.
  start: () => ({ dishes: [{ id: 0, name: "Soup", votes: 2 }], idea: "" }),
  // What the boxes of the drawing hold for that. It runs again after each `set`.
  show: ({ dishes, idea }, set) =>
    fill(Drawing, "Dinner", {
      Dish: each(dishes, ({ id, name, votes }) => ({
        Name: name,
        Votes: `${votes}`,
        "Me too": () => set((now) => vote(now, id)),
      })),
      Idea: { value: idea, onType: (text) => set(() => ({ idea: text })), onEnter: () => set(add) },
    }),
};

play(document.getElementById("app") as HTMLElement, dinner, { skin: withoutNames(bones) });
```

`index.html` has an element with a size. It asks for `main.js`, and that gets made out of `main.ts`:

```html
<!doctype html>
<html lang="en" style="background: light-dark(#fcfbf8, #121316)">
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <meta name="text-scale" content="scale" />
  <meta name="color-scheme" content="light dark" />
  <title>Dinner</title>
  <div id="app" style="position: fixed; inset: 0; margin: auto; max-width: 480px"></div>
  <script type="module" src="main.js"></script>
</html>
```

Then start it, and open the address that it says:

```bash
npm install @fitzzero/quickdraw-ui esbuild
npx --no-install quickdraw-ui dev
```

Change a word in one of these files, and the open page has it. `npx --no-install quickdraw-ui build` makes finished files, and `npx --no-install quickdraw-ui start` sends them. [One command for an app](docs/develop.md) has all of that, and an app with several pages and a server.

- **In a folder that lies in another project,** `npm init -y` comes first. Otherwise npm takes the package into that one.
- **The package has several doors,** and none is called `@fitzzero/quickdraw-ui` alone. Most apps need these four: `/draw` for the drawing and for what its boxes hold, `/engine` for the types of a page with a state, `/skin` for the plain look, and `/web` to run it. With several pages, that's `/web/pages`. [Every name](docs/names.md) says where the others come from.
- **Change a word in `drawing.ts`,** and the compiler says what `main.ts` has to give now: in your editor, or with `npx -p typescript tsc --noEmit main.ts`. Once your folder has a `tsconfig.json`, leave the name of the file away there. [The words of a drawing](docs/drawing.md) and [code for it](docs/code.md) have everything that can stand in the two.
- **Letters are as large as somebody has set them,** in their browser or on their iPhone. For Chrome on Android, the page asks for that with `text-scale`.
- **`bones` is the plain look,** by day and by night. It draws an edge around a box, but not around one that is [called `Row` or `Column`](docs/drawing.md#names-and-addresses). [Looks](docs/looks.md) says how to write one of your own.
- **You have a bundler already?** Then keep it, and leave `esbuild` out of the first line. With Vite, the second one is `npx vite`, and with esbuild alone `npx esbuild main.ts --bundle --outdir=. --servedir=. --watch=forever`.
- **In a `tsconfig.json`,** TypeScript 6 and 7 need nothing but `"strict": true`. 5.9 also wants `"module": "esnext"`, `"moduleResolution": "bundler"` and `"target": "es2022"`. If you set `lib`, it has to hold `"ES2022"`, `"DOM"` and `"DOM.Iterable"`.
- **`^0.6.0` takes fixes,** and never a release that asks something of your app. [CHANGELOG.md](https://github.com/fitzzero/quickdraw-ui/blob/main/CHANGELOG.md) says what each one changes.
- **What isn't released yet** comes from GitHub, with the full commit: `npm install --allow-git=root github:fitzzero/quickdraw-ui#<commit>`. That's TypeScript as we write it, without a build, and your bundler compiles it like your own files. pnpm and bun take the same address without the flag.

## What it can't do yet

- **There is no player for iOS.** Today it runs in browsers.
- **In [a table](docs/drawing.md#tables), no cell goes over several columns,** and nobody can pull a column wider.
- **[Whoever chooses out of a list](docs/drawing.md#choosing) gets the one of their browser,** which has no search.
- **Of what appears, only notes on top, what others write in a chat and what is wrong with a field are read out** to whoever can't see the page. [An app says the rest itself](docs/accessibility.md#what-you-say-yourself).
- **A page goes from left to right,** also in a language that goes the other way.
- **A picture from code is at most 256 pixels large.** In a larger box, one only sees its letter.
- **Words that have no room go on in the next line.** None of them ends with "…".
- **An app with a single page, as this one, is empty until its script has come,** unless [you write it before](docs/code.md#a-page-that-is-there-before-its-script). With [several pages](docs/pages.md), `quickdraw-ui build` writes each of them into its HTML.

## Where to go on

These pages come along with the package, without their pictures, in `node_modules/@fitzzero/quickdraw-ui/docs`. So whoever builds your app always has the ones that fit it.

- [Parts to take](docs/parts.md): a list from a server, a question, a menu, the frame of an app and five more, each with all of its code. Look there before you draw one yourself. [All of them run on a page](https://fitzzero.github.io/quickdraw-ui/parts/).
- [The words of a drawing](docs/drawing.md): boxes, sizes, places, lists, states and menus.
- [Forms](docs/forms.md): every form input on one page, saving with `quickdraw-core`, `inputsOf`, and ten recipes.
- [Code for it](docs/code.md): what each box gets, a page with a state, lists, fields, choices, sliders, pictures, menus, and tests.
- [Several pages](docs/pages.md): an address for each, the way there and back, and what all of them share.
- [One command for an app](docs/develop.md): it shows the app while you write it, and makes finished files. With a whole app to copy.
- [Where an app runs](docs/hosts.md): one folder for your own server, for Cloudflare, for an image and for any host of plain files.
- [Data from a server](docs/data.md): a list that is on its way, one that can't come, and "Try again".
- [Several languages](docs/languages.md): one drawing, and the words of each language in code.
- [Whoever can't see the page](docs/accessibility.md): what comes by itself, which names one hears, and what an app has to say. Also for larger letters, other colors, and a page that somebody has translated.
- [Charts](docs/charts.md): one for everything that changes over time, and how to read it.
- [Scenes](docs/scenes.md): things that stand in space, as large as your numbers say, and how one flies from page to page.
- [Looks](docs/looks.md): the bones, their inks, a look of your own, and one for all pages.
- [A lab for your app](docs/lab.md): every part and page of it, in all its states, and nobody writes a list of them.
- [Drawing by hand](docs/by-hand.md): what one can do on a board, with all its tools.
- [A board in an app](docs/board.md), also one that is kept without a server, and [a server for boards](docs/server.md) with people and agents at them.
- [A drawing as short text](docs/short-text.md): the way from a board into a file, and a drawing as data.
- [Speed](docs/speed.md): what an app downloads, long lists, and how to measure.
- [What you can rely on](docs/versions.md): what stays the same in the next version, and two versions at once.
- [Every name](docs/names.md) that an app can import, and where it comes from.
- [A whole app that runs on it](https://github.com/fitzzero/quickdraw-starter/tree/dev/apps/web-experimental): several pages, five looks, live data and a router.
- [VISION.md](https://github.com/fitzzero/quickdraw-ui/blob/main/VISION.md): the idea, and the road ahead. [CONTRIBUTING.md](https://github.com/fitzzero/quickdraw-ui/blob/main/CONTRIBUTING.md): the folders, and how a change gets in. [Releasing](https://github.com/fitzzero/quickdraw-ui/blob/main/docs/releasing.md): how a release goes. The license is [MIT](LICENSE).
